import { useEffect, useId, useRef, type KeyboardEvent, type ReactNode } from 'react';
import { createPortal } from 'react-dom';

const FOCUSABLE = 'button:not(:disabled), input:not(:disabled), a[href]';

interface ModalProps {
  title: string;
  text?: string;
  wide?: boolean;
  onClose(): void;
  children: ReactNode;
}

/** Fokus oyna ichida qoladi, Esc yopadi, yopilganda fokus oldingi joyiga qaytadi. */
export function Modal({ title, text, wide = false, onClose, children }: ModalProps) {
  const box = useRef<HTMLDivElement>(null);
  const id = useId();

  useEffect(() => {
    const before = document.activeElement;
    const root = document.getElementById('root');
    if (root) root.inert = true;
    const items = [...box.current?.querySelectorAll<HTMLElement>(FOCUSABLE) ?? []];
    // Oddiy savolda xavfsiz (oxirgi) tugma, formada birinchi maydon.
    (items.find(item => item.matches('input')) ?? items.at(-1))?.focus();
    return () => {
      if (root) root.inert = false;
      if (before instanceof HTMLElement) before.focus();
    };
  }, []);

  const onKeyDown = (event: KeyboardEvent) => {
    if (event.key === 'Escape') {
      event.stopPropagation();
      onClose();
    }
    if (event.key !== 'Tab') return;
    const items = [...box.current?.querySelectorAll<HTMLElement>(FOCUSABLE) ?? []];
    const edge = event.shiftKey ? items[0] : items.at(-1);
    if (document.activeElement !== edge) return;
    event.preventDefault();
    (event.shiftKey ? items.at(-1) : items[0])?.focus();
  };

  return createPortal(
    <div className="modal">
      {/* oxlint-disable-next-line jsx-a11y/no-noninteractive-element-interactions -- Esc va Tab faqat oyna uchun */}
      <div ref={box} className={`modal__box ${wide ? 'modal__box--wide' : ''}`} role="dialog" aria-modal="true"
        aria-labelledby={`${id}-nom`} aria-describedby={text ? `${id}-matn` : undefined} onKeyDown={onKeyDown}>
        <h2 className="h2" id={`${id}-nom`}>{title}</h2>
        {text && <p id={`${id}-matn`}>{text}</p>}
        {children}
      </div>
    </div>,
    document.body,
  );
}
