import { useEffect, useId, useLayoutEffect, useRef, useState, type KeyboardEvent, type ReactNode, type RefObject } from 'react';
import { createPortal } from 'react-dom';
import { Icon, type IconName } from './Icon';
import { useOnline } from './surface';

export interface MenuItem {
  label: string;
  icon: IconName;
  danger?: boolean;
  /** Internet kerak: uzilganda o'chadi */
  network?: boolean;
  disabled?: boolean;
  onSelect(): void;
}

interface MenuProps {
  /** Tugmaning vazifasi, ekran o'qigichga */
  label: string;
  items: readonly MenuItem[];
  /** Ro'yxat ustidagi yozuv */
  header?: ReactNode;
  className?: string;
  /** Tugmaning ichi, berilmasa uch nuqta */
  children?: ReactNode;
}

/**
 * Tugma ostida ochiladigan amallar. Yo'nalish tugmalari bilan yuriladi, Esc va tashqariga bosish yopadi, fokus tugmaga
 * qaytadi. Ro'yxat `body` ga chiziladi: karta va jadvalning chekkasi uni kesib qo'ymaydi.
 */
export function Menu({ label, items, header, className = 'iconbtn', children }: MenuProps) {
  const [open, setOpen] = useState(false);
  const trigger = useRef<HTMLButtonElement>(null);
  const id = useId();
  const close = (focus: boolean) => {
    setOpen(false);
    if (focus) trigger.current?.focus();
  };
  return (
    <>
      <button ref={trigger} type="button" className={className} aria-label={label} title={children ? undefined : label} aria-haspopup="menu" aria-expanded={open}
        aria-controls={open ? id : undefined} onClick={() => setOpen(!open)}
        onKeyDown={event => {
          if (event.key !== 'ArrowDown') return;
          event.preventDefault();
          setOpen(true);
        }}>
        {children ?? <Icon name="more" />}
      </button>
      {open && <MenuList id={id} label={label} items={items} header={header} trigger={trigger} onClose={close} />}
    </>
  );
}

const GAP = 6;
const EDGE = 8;

function MenuList({ id, label, items, header, trigger, onClose }: {
  id: string; label: string; items: readonly MenuItem[]; header: ReactNode; trigger: RefObject<HTMLButtonElement | null>; onClose(focus: boolean): void;
}) {
  const box = useRef<HTMLDivElement>(null);
  const online = useOnline();
  const latest = useRef(onClose);
  useEffect(() => { latest.current = onClose; });

  // Tugmaning tagida, o'ng chekkasi bilan teng. Pastda joy yetmasa ustida.
  useLayoutEffect(() => {
    if (!box.current || !trigger.current) return;
    const { style, offsetWidth, offsetHeight } = box.current;
    const button = trigger.current.getBoundingClientRect();
    const below = button.bottom + GAP;
    style.left = `${Math.max(EDGE, Math.min(button.right - offsetWidth, innerWidth - offsetWidth - EDGE))}px`;
    style.top = `${below + offsetHeight + EDGE <= innerHeight ? below : Math.max(EDGE, button.top - GAP - offsetHeight)}px`;
    box.current.querySelector<HTMLElement>('[role="menuitem"]:not(:disabled)')?.focus({ preventScroll: true });
  }, [trigger]);

  useEffect(() => {
    const onPointer = (event: PointerEvent) => {
      const target = event.target as Node;
      if (!box.current?.contains(target) && !trigger.current?.contains(target)) latest.current(false);
    };
    const onMove = () => latest.current(false);
    document.addEventListener('pointerdown', onPointer);
    window.addEventListener('resize', onMove);
    window.addEventListener('scroll', onMove, true);
    return () => {
      document.removeEventListener('pointerdown', onPointer);
      window.removeEventListener('resize', onMove);
      window.removeEventListener('scroll', onMove, true);
    };
  }, [trigger]);

  const onKeyDown = (event: KeyboardEvent) => {
    if (event.key === 'Escape' || event.key === 'Tab') {
      event.preventDefault();
      event.stopPropagation();
      onClose(true);
      return;
    }
    const options = [...box.current?.querySelectorAll<HTMLElement>('[role="menuitem"]:not(:disabled)') ?? []];
    const at = options.indexOf(document.activeElement as HTMLElement);
    const next = { ArrowDown: (at + 1) % options.length, ArrowUp: (at - 1 + options.length) % options.length, Home: 0, End: options.length - 1 }[event.key];
    if (next === undefined) return;
    event.preventDefault();
    options[next]?.focus();
  };

  return createPortal(
    <div ref={box} className="menyu">
      {header && <div className="menyu__bosh">{header}</div>}
      <div id={id} role="menu" aria-label={label} tabIndex={-1} onKeyDown={onKeyDown}>
        {items.map(({ label: name, icon, danger, network, disabled, onSelect }) => (
          <button key={name} type="button" role="menuitem" tabIndex={-1} className={`menyu__band ${danger ? 'menyu__band--xavf' : ''}`}
            disabled={disabled || (network && !online)} onClick={() => { onClose(true); onSelect(); }}>
            <Icon name={icon} />{name}
          </button>
        ))}
      </div>
    </div>,
    document.body,
  );
}
