import { useEffect, useRef, useState } from 'react';

/** Bundan kichik farq manzil qatori yashirinishi, kattasi klaviatura. */
const MIN_KEYBOARD = 150;

/**
 * Ekran klaviaturasi. Ochiq bo'lsa sahifa pastidan qancha joy yopilgani (px), yopiq bo'lsa null.
 * iOS va Android Chrome da sahifa kichraymaydi, faqat visualViewport kichrayadi; boshqalarida ikkalasi ham.
 */
export function useKeyboard(focused: boolean): number | null {
  const [covered, setCovered] = useState<number | null>(null);
  /** Klaviatura yopiq paytdagi balandlik, shu kenglik uchun. */
  const full = useRef({ width: 0, height: 0 });

  useEffect(() => {
    const viewport = window.visualViewport;
    if (!viewport || !matchMedia('(pointer: coarse)').matches) return;
    const measure = () => {
      const { innerWidth: width, innerHeight } = window;
      const before = full.current.width === width ? full.current.height : 0; // ekran burilsa qaytadan o'lchanadi
      full.current = { width, height: Math.max(before, innerHeight, viewport.height) };
      const open = focused && viewport.scale === 1 && full.current.height - viewport.height > MIN_KEYBOARD;
      setCovered(open ? Math.max(0, Math.round(innerHeight - viewport.height - viewport.offsetTop)) : null);
    };
    measure();
    viewport.addEventListener('resize', measure);
    viewport.addEventListener('scroll', measure);
    return () => {
      viewport.removeEventListener('resize', measure);
      viewport.removeEventListener('scroll', measure);
    };
  }, [focused]);

  return covered;
}
