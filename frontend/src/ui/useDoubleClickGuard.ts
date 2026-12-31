import { useEffect, useLayoutEffect, useRef } from 'react';

/**
 * Ikki marta bosishning ikkinchisi almashib bo'lgan ekrandagi tugmaga tushsa, e'tiborga olinmaydi: aks holda bitta
 * bosqich o'tib ketardi. Alohida bosishlarga tegmaydi, ular qanchalik tez bo'lsa ham.
 */
export function useDoubleClickGuard(screen: string | number): void {
  const shown = useRef(screen);
  useLayoutEffect(() => { shown.current = screen; });
  useEffect(() => {
    let started = shown.current;
    const guard = (event: MouseEvent) => {
      // detail: ketma-ket nechanchi bosish, klaviaturada 0
      if (event.detail < 2) started = shown.current;
      else if (started !== shown.current) {
        event.preventDefault();
        event.stopPropagation();
      }
    };
    document.addEventListener('click', guard, true);
    return () => document.removeEventListener('click', guard, true);
  }, []);
}
