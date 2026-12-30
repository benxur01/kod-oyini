import { createContext, useContext, useLayoutEffect } from 'react';

export type Size = 'telefon' | 'ish' | 'proyektor';
export type Background = 'calm' | 'lime' | 'sky' | 'ok' | 'bad' | 'yellow';

/** Dizayndagi `data-yuza` (o'lchamlar) va `data-fon` (fon) butun sahifaga qo'yiladi. */
export function useSurface(size: Size, background: Background): void {
  useLayoutEffect(() => {
    document.documentElement.dataset.yuza = size;
    document.body.dataset.fon = background;
  }, [size, background]);
}

/** Internet bormi: `network` belgili tugmalar uzilganda o'chadi. */
export const OnlineContext = createContext(true);
export const useOnline = () => useContext(OnlineContext);
