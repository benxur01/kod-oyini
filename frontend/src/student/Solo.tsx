import type { ReactNode } from 'react';
import { CodeSticker, Page } from '../ui/display';
import { useSurface, type Background } from '../ui/surface';

/** O'quvchining bitta kartali ekrani: PIN, kutish, natija va h.k. */
export function Solo({ background, className = '', children }: { background: Background; className?: string; children: ReactNode }) {
  useSurface('telefon', background);
  return <Page className="student"><main className={`solo ${className}`}>{children}</main></Page>;
}

export function Decoration() {
  return (
    <div className="solo__deco" aria-hidden="true">
      <CodeSticker className="tilt-ll d1 sticker--yellow">def</CodeSticker>
      <CodeSticker className="tilt-r d2 sticker--sky">print()</CodeSticker>
      <CodeSticker className="tilt-rr d3 sticker--coral">class</CodeSticker>
      <CodeSticker className="tilt-l d4">self</CodeSticker>
    </div>
  );
}
