import type { GameSettings, HostReveal, IntroTask, Podium, PodiumResult, PublicTask, RoundResult, Scoreboard } from '../api/types';

/** STOMP hodisalari, docs/api.md dagi jadvaldan. Bir xil `type` har kanalda boshqa ma'lumot bilan keladi. */

interface Envelope<Type extends string, Data> {
  type: Type;
  gameId: string;
  seq: number;
  serverTime: string;
  data: Data;
}

export interface LobbyPlayer {
  id: string;
  nickname: string;
  ready: boolean;
  connected: boolean;
}

export type GameEvent =
  | Envelope<'LOBBY', { playerCount: number; locked: boolean }>
  | Envelope<'COUNTDOWN', { index: number; total: number; title: string; startsAt: string; task: IntroTask }>
  | Envelope<'QUESTION', { index: number; total: number; startsAt: string; endsAt: string; task: PublicTask }>
  | Envelope<'GRADING', { index: number }>
  | Envelope<'REVEAL', Omit<HostReveal, 'solution' | 'answers'>>
  | Envelope<'SCOREBOARD', Scoreboard>
  | Envelope<'PODIUM', Podium>
  | Envelope<'FINISHED', { reason: 'ENDED' | 'IDLE' }>;

export type HostEvent =
  | Envelope<'LOBBY', { players: LobbyPlayer[]; locked: boolean }>
  | Envelope<'ANSWER_COUNT', { submitted: number; players: number }>
  | Envelope<'GRADING', { graded: number; submitted: number; delayed: boolean }>
  | Envelope<'REVEAL', HostReveal>
  /** Savol matni telefonlarga yuborilmaydigan xonada: to'liq savol faqat shu yerda */
  | Envelope<'TASK', { task: PublicTask | IntroTask }>
  | Envelope<'SETTINGS', { settings: GameSettings; nextAt: string | null }>;

export type ResultEvent =
  | Envelope<'REVEAL', RoundResult>
  | Envelope<'PODIUM', PodiumResult>
  | Envelope<'KICKED', Record<string, never>>;

export type Incoming =
  | { channel: 'game'; event: GameEvent }
  | { channel: 'host'; event: HostEvent }
  | { channel: 'result'; event: ResultEvent };

export type Channel = Incoming['channel'];
