import { useSyncExternalStore } from 'react';

function subscribe(listener: () => void) {
  document.addEventListener('fullscreenchange', listener);
  return () => document.removeEventListener('fullscreenchange', listener);
}

/** Butun ekran. `supported` false bo'lsa (masalan iPhone) tugma chiqarilmaydi. Rejim sahifa bosqichlari almashganda ham qoladi. */
export function useFullscreen() {
  const active = useSyncExternalStore(subscribe, () => Boolean(document.fullscreenElement));
  // Brauzer rad etsa hech narsa o'zgarmaydi, tugma o'sha-o'sha turadi.
  const toggle = () => void (active ? document.exitFullscreen() : document.documentElement.requestFullscreen()).catch(() => undefined);
  return { supported: Boolean(document.fullscreenEnabled), active, toggle };
}
