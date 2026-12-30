import { useSyncExternalStore } from 'react';
import { storage } from './storage';

/** Qisqa signallar, musiqa fayli yo'q. */
const KEY = 'kod-oyini:ovozsiz';
let muted = storage.getItem(KEY) === '1';
let context: AudioContext | null = null;
const listeners = new Set<() => void>();

const SOUNDS = {
  join: [[660, 0, 0.09]],
  tick: [[880, 0, 0.1]],
  go: [[1320, 0, 0.25]],
  end: [[523, 0, 0.18], [392, 0.18, 0.35]],
} satisfies Record<string, [frequency: number, delay: number, length: number][]>;

export function play(name: keyof typeof SOUNDS): void {
  if (muted) return;
  try {
    context ??= new AudioContext();
    // Sahifa qayta yuklangach birinchi bosishgacha brauzer ovozni to'xtatib turadi.
    if (context.state === 'suspended') {
      void context.resume();
      return;
    }
    for (const [frequency, delay, length] of SOUNDS[name]) {
      const oscillator = context.createOscillator();
      const gain = context.createGain();
      const start = context.currentTime + delay;
      oscillator.frequency.value = frequency;
      gain.gain.setValueAtTime(0.08, start);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + length);
      oscillator.connect(gain).connect(context.destination);
      oscillator.start(start);
      oscillator.stop(start + length);
    }
  } catch { /* ovoz bo'lmasa ham o'yin davom etadi */ }
}

export function useMuted(): [boolean, () => void] {
  const value = useSyncExternalStore(listener => {
    listeners.add(listener);
    return () => listeners.delete(listener);
  }, () => muted);
  return [value, () => {
    muted = !muted;
    if (muted) storage.setItem(KEY, '1');
    else storage.removeItem(KEY);
    listeners.forEach(listener => listener());
  }];
}
