import { useSyncExternalStore } from 'react';

function subscribe(listener: () => void) {
  window.addEventListener('online', listener);
  window.addEventListener('offline', listener);
  return () => {
    window.removeEventListener('online', listener);
    window.removeEventListener('offline', listener);
  };
}

/** O'yindan tashqaridagi sahifalar uchun. O'yin ichida ulanish holatini GameClient biladi. */
export const useBrowserOnline = () => useSyncExternalStore(subscribe, () => navigator.onLine);
