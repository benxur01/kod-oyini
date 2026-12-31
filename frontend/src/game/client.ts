import { Client, ReconnectionTimeMode, type StompHeaders } from '@stomp/stompjs';
import type { StateResponse } from '../api/types';
import { ApiError, isTransient } from '../api/http';
import { ServerClock } from './clock';
import type { Channel, Incoming } from './events';
import { initialModel, reduce, type Action, type GameState, type Model } from './model';

/** gone: o'yin yo'q yoki token bekor qilingan, qayta urinish foydasiz. */
export type LoadError = 'gone' | 'failed' | null;

export interface GameView {
  state: GameState | null;
  online: boolean;
  kicked: boolean;
  error: LoadError;
}

export interface GameClientOptions {
  gameId: string;
  channels: Channel[];
  headers(): Promise<StompHeaders>;
  fetchState(): Promise<StateResponse>;
  /** Hammasi joyida bo'lganda ham holat shuncha vaqtda bir solishtiriladi (ms). */
  recheckEvery: number;
}

const TICK = 500;
const RETRY = 2_000;
/** Ulangandan keyin holat shu paytlarda yana solishtiriladi: obuna kuchga kirguncha ketgan hodisa bizga kelmagan. */
const SETTLE = [2_000, 8_000];
/** Server o'zi almashtiradigan bosqich shuncha kechiksa, hodisa yo'qolgan bo'lishi mumkin. */
const OVERDUE = 1_500;
const GRACE = 2_000;

/**
 * Bitta o'yinga ulanish: STOMP hodisalari + GET /state. Hodisa tushib qolsa, ulanish tiklansa yoki sahifa qayta
 * ochilsa holat serverdan so'raladi. WebSocket umuman ishlamasa ham (maktab proksisi) o'yin so'rovlar bilan davom etadi.
 */
export class GameClient {
  readonly clock = new ServerClock();
  private model: Model = initialModel;
  private view: GameView = { state: null, online: true, kicked: false, error: null };
  private readonly listeners = new Set<() => void>();
  private stomp: Client | null = null;
  private connected = false;
  private timer: ReturnType<typeof setInterval> | undefined;
  private loading: Promise<void> | null = null;
  private again = false;
  private lastLoad = 0;
  private lastFailed = false;
  private settleAt: number[] = [];
  private gone = false;

  constructor(private readonly options: GameClientOptions) {}

  readonly subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  };

  readonly getView = (): GameView => this.view;

  start(): void {
    this.connect();
    void this.refresh();
    this.timer = setInterval(() => this.tick(), TICK);
    document.addEventListener('visibilitychange', this.onVisible);
    window.addEventListener('online', this.onOnline);
    window.addEventListener('offline', this.onOffline);
  }

  stop(): void {
    clearInterval(this.timer);
    document.removeEventListener('visibilitychange', this.onVisible);
    window.removeEventListener('online', this.onOnline);
    window.removeEventListener('offline', this.onOffline);
    this.disconnect();
  }

  /** Serverdagi holatni oladi. Bir vaqtda bitta so'rov; shu orada yana so'ralsa, tugagach qaytariladi. */
  refresh(): Promise<void> {
    if (this.loading) {
      this.again = true;
      return this.loading;
    }
    this.loading = this.load().finally(() => { this.loading = null; });
    return this.loading;
  }

  markSubmitted(taskId: string): void {
    this.dispatch({ type: 'submitted', taskId });
  }

  private get finished(): boolean {
    return this.gone || this.model.kicked || this.model.state?.status === 'FINISHED';
  }

  private async load(): Promise<void> {
    do {
      this.again = false;
      this.dispatch({ type: 'fetch' });
      const sentAt = Date.now();
      this.lastLoad = sentAt;
      try {
        const response = await this.options.fetchState();
        this.clock.sample(response.serverTime, sentAt, Date.now());
        this.lastFailed = false;
        this.dispatch({ type: 'snapshot', response });
      } catch (error) {
        this.lastFailed = true;
        this.gone = error instanceof ApiError && !isTransient(error);
        this.dispatch({ type: 'fetch-failed' });
      }
    } while (this.again && !this.lastFailed);
    if (this.finished) this.disconnect();
  }

  private tick(): void {
    if (this.finished || this.loading || !navigator.onLine) return;
    const now = Date.now();
    const settled = this.settleAt.length === 0 || now < this.settleAt[0]!;
    if (settled && now - this.lastLoad < this.wait()) return;
    this.settleAt = this.settleAt.filter(at => at > now);
    void this.refresh();
  }

  /** Oxirgi so'rovdan keyin qancha kutiladi. */
  private wait(): number {
    const { state, gap } = this.model;
    if (gap && !this.lastFailed) return 0;
    if (!state || gap || this.lastFailed || !this.connected) return RETRY;
    const now = this.clock.now();
    const overdue = (state.status === 'COUNTDOWN' && state.startsAt !== null && now > state.startsAt + OVERDUE)
      || (state.status === 'QUESTION' && state.endsAt !== null && now > state.endsAt + GRACE + OVERDUE)
      || (state.host?.nextAt != null && now > state.host.nextAt + OVERDUE);
    return overdue ? RETRY : this.options.recheckEvery;
  }

  private connect(): void {
    const stomp = new Client({
      brokerURL: `${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/ws`,
      reconnectDelay: 500,
      maxReconnectDelay: 5_000,
      reconnectTimeMode: ReconnectionTimeMode.EXPONENTIAL,
      connectionTimeout: 8_000,
      beforeConnect: async client => {
        // Token olinmasa eskisi bilan uriniladi: server rad etsa, keyingi urinishda yana so'raladi.
        client.connectHeaders = await this.options.headers().catch(() => client.connectHeaders);
      },
      onConnect: () => {
        const topic = `/topic/game/${this.options.gameId}`;
        const destinations: Record<Channel, string> = { game: topic, host: `${topic}/host`, result: '/user/queue/result' };
        for (const channel of this.options.channels) {
          stomp.subscribe(destinations[channel], message => {
            this.receive({ channel, event: JSON.parse(message.body) } as Incoming);
          });
        }
        this.connected = true;
        // Obuna serverda birozdan keyin kuchga kiradi, server endi yongan va band bo'lsa bir necha soniyadan keyin.
        void this.refresh();
        this.settleAt = SETTLE.map(delay => Date.now() + delay);
      },
      onWebSocketClose: () => {
        if (!this.connected) return;
        this.connected = false;
        if (!this.finished) void this.refresh();
      },
      onStompError: () => void this.refresh(),
    });
    this.stomp = stomp;
    stomp.activate();
  }

  private disconnect(): void {
    this.connected = false;
    void this.stomp?.deactivate();
    this.stomp = null;
  }

  private receive(incoming: Incoming): void {
    this.clock.sampleEvent(incoming.event.serverTime, Date.now());
    this.dispatch({ type: 'event', incoming });
    if (this.finished) {
      // Yakuniy natija hodisada kelmagan bo'lishi mumkin (o'yin harakatsizlikdan yopilganda).
      if (this.model.kicked) this.disconnect();
      else void this.refresh();
    } else if (this.model.gap) {
      void this.refresh();
    }
  }

  private readonly onVisible = () => {
    if (document.visibilityState === 'visible' && !this.finished) void this.refresh();
  };

  private readonly onOnline = () => {
    if (this.finished) return;
    this.disconnect();
    this.connect();
    void this.refresh();
  };

  private readonly onOffline = () => this.publish();

  private dispatch(action: Action): void {
    this.model = reduce(this.model, action);
    this.publish();
  }

  private publish(): void {
    const { state, kicked } = this.model;
    const online = navigator.onLine && (this.connected || !this.lastFailed);
    const error = this.gone ? 'gone' : !state && this.lastFailed ? 'failed' : null;
    const old = this.view;
    if (old.state === state && old.kicked === kicked && old.online === online && old.error === error) return;
    this.view = { state, kicked, online, error };
    this.listeners.forEach(listener => listener());
  }
}
