import { useMutation } from '@tanstack/react-query';
import { useRef, useState, type CSSProperties, type KeyboardEvent } from 'react';
import { messageOf } from '../../api/http';
import type { TaskType } from '../../api/types';
import { TYPE_NAMES } from '../../ui/Choice';
import { Button } from '../../ui/controls';
import { Notice } from '../../ui/display';
import { Icon, type IconName } from '../../ui/Icon';
import { Modal } from '../../ui/Modal';
import { TaskPicker } from '../TaskPicker';
import { MAX_TASKS } from './fields';
import type { QuizEditor } from './store';

const TILES: readonly { type: TaskType; icon: IconName; color: string; text: string }[] = [
  { type: 'QUIZ', icon: 'list', color: 'yellow', text: "2 tadan 4 tagacha javob, o'quvchi bittasini tanlaydi." },
  { type: 'TRUE_FALSE', icon: 'either', color: 'sky', text: "Fikr to'g'rimi yoki noto'g'ri, bitta bosishda." },
  { type: 'CODE', icon: 'code', color: 'lime', text: "O'quvchi Python kodi yozadi, uni server testlarda tekshiradi." },
];

const TABS = [['yangi', "Qo'shish"], ['tayyor', 'Tayyor topshiriqlar']] as const;
type Tab = typeof TABS[number][0];

/** "Qo'shish" tugmasi yonida ochiladi: savol turlari va tayyor 50 topshiriq. */
export function AddPanel({ editor, room, top, onAdd, onClose }: { editor: QuizEditor; room: number; /** Tugmaning balandligi */ top: number; onAdd(type: TaskType): void; onClose(): void }) {
  const [tab, setTab] = useState<Tab>('yangi');
  const tabs = useRef<HTMLDivElement>(null);
  const onKey = (event: KeyboardEvent) => {
    if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
    const next = tab === 'yangi' ? 'tayyor' : 'yangi';
    setTab(next);
    tabs.current?.querySelector<HTMLElement>(`#qoshish-${next}`)?.focus();
  };
  return (
    <Modal title="Savol qo'shish" className={`modal--yon ${tab === 'tayyor' ? 'modal--tayyor' : ''}`} dismissable style={{ '--tepa': `${top}px` } as CSSProperties} onClose={onClose}>
      <div className="tabs" role="tablist" aria-label="Qayerdan" tabIndex={-1} ref={tabs} onKeyDown={onKey}>
        {TABS.map(([id, name]) => (
          <button key={id} type="button" role="tab" className="tab" id={`qoshish-${id}`} aria-selected={tab === id} aria-controls="qoshish-ichi"
            tabIndex={tab === id ? 0 : -1} onClick={() => setTab(id)}>{name}</button>
        ))}
      </div>
      <div id="qoshish-ichi" role="tabpanel" aria-labelledby={`qoshish-${tab}`} className="qoshish">
        {tab === 'tayyor' ? <Ready editor={editor} room={room} onClose={onClose} /> : (
          <ul className="turlar">
            {TILES.map(({ type, icon, color, text }, i) => (
              <li key={type}>
                <button type="button" className="tur" data-birinchi={i ? undefined : true} onClick={() => onAdd(type)}>
                  <span className={`tur__belgi card--${color}`}><Icon name={icon} /></span>
                  <span><b>{TYPE_NAMES[type]}</b><span className="tur__matn">{text}</span></span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
    </Modal>
  );
}

function Ready({ editor, room, onClose }: { editor: QuizEditor; room: number; onClose(): void }) {
  const [chosen, setChosen] = useState<string[]>([]);
  const add = useMutation({ mutationFn: () => editor.importTasks(chosen), onSuccess: onClose });
  const tooMany = chosen.length > room;
  return (
    <form className="modal__form modal__form--picker" noValidate onSubmit={event => {
      event.preventDefault();
      if (chosen.length && !tooMany && !add.isPending) add.mutate();
    }}>
      <TaskPicker chosen={chosen} onChange={setChosen} />
      {add.isError || tooMany ? <Notice tone="bad">{tooMany ? `O'yinda ko'pi bilan ${MAX_TASKS} ta savol bo'ladi, yana ${room} ta joy bor.` : messageOf(add.error)}</Notice>
        : <p className="strong" role="status">{chosen.length ? `${chosen.length} ta savol tanlandi` : "Hammasi kod savollari. Ro'yxat oxiriga qo'shiladi, keyin tahrirlasa bo'ladi."}</p>}
      <div className="modal__acts">
        <Button type="submit" kind="primary" network busy={add.isPending} disabled={!chosen.length || tooMany}>{add.isPending ? "Qo'shilmoqda" : "Tanlanganlarni qo'shish"}</Button>
      </div>
    </form>
  );
}
