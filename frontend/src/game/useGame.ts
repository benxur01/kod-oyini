import { useEffect, useState, useSyncExternalStore } from 'react';
import { GameClient, type GameClientOptions } from './client';

/** `options` faqat birinchi chizishda o'qiladi: boshqa o'yin uchun komponentga `key` bering. */
export function useGame(options: () => GameClientOptions) {
  const [client] = useState(() => new GameClient(options()));
  useEffect(() => {
    client.start();
    return () => client.stop();
  }, [client]);
  return { client, ...useSyncExternalStore(client.subscribe, client.getView) };
}

/** `active` paytida server vaqti bilan har `step` ms da qayta chizadi. */
export function useServerNow(client: GameClient, active: boolean, step = 200): number {
  const [now, setNow] = useState(() => client.clock.now());
  useEffect(() => {
    if (!active) return;
    const update = () => setNow(client.clock.now());
    update();
    const timer = setInterval(update, step);
    return () => clearInterval(timer);
  }, [client, active, step]);
  return now;
}
