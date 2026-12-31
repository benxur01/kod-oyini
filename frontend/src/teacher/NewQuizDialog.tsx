import { useMutation } from '@tanstack/react-query';
import { useState } from 'react';
import { messageOf } from '../api/http';
import type { Quiz } from '../api/types';
import { Button } from '../ui/controls';
import { Notice } from '../ui/display';
import { Icon } from '../ui/Icon';
import { Modal } from '../ui/Modal';
import { teacherApi } from './api';
import { TaskPicker } from './TaskPicker';

/** Nom so'ralmaydi: u muharrirda, "Sozlamalar" da yoziladi. */
export function NewQuizDialog({ onClose, onBlank, onCreated }: { onClose(): void; onBlank(): void; onCreated(quiz: Quiz): void }) {
  const [picking, setPicking] = useState(false);
  if (picking) return <PickDialog onBack={() => setPicking(false)} onClose={onClose} onCreated={onCreated} />;
  return (
    <Modal title="Yangi o'yin" className="modal--yangi" onClose={onClose}>
      <ul className="turlar">
        <li><button type="button" className="tur" data-birinchi onClick={onBlank}>
          <span className="tur__belgi card--yellow"><Icon name="plus" /></span>
          <span><b>Bo'sh o'yin</b><span className="tur__matn">Savollarni o'zingiz yozasiz: test, to'g'ri yoki noto'g'ri, kod yozish.</span></span>
        </button></li>
        <li><button type="button" className="tur" onClick={() => setPicking(true)}>
          <span className="tur__belgi card--sky"><Icon name="book" /></span>
          <span><b>Tayyor savollardan</b><span className="tur__matn">Tayyor 50 ta kod topshirig'idan tanlaysiz, keyin tahrirlasa bo'ladi.</span></span>
        </button></li>
      </ul>
      <div className="modal__acts"><Button onClick={onClose}>Bekor qilish</Button></div>
    </Modal>
  );
}

function PickDialog({ onBack, onClose, onCreated }: { onBack(): void; onClose(): void; onCreated(quiz: Quiz): void }) {
  const [chosen, setChosen] = useState<string[]>([]);
  // Javob kelmay, tugma qayta bosilsa ham bitta o'yin yaratiladi.
  const [key] = useState(() => crypto.randomUUID());
  const create = useMutation({ mutationFn: () => teacherApi.createFrom(chosen, key), onSuccess: onCreated });
  return (
    <Modal title="Tayyor savollardan" wide onClose={onClose}>
      <form className="modal__form modal__form--picker" noValidate onSubmit={event => {
        event.preventDefault();
        if (chosen.length && !create.isPending) create.mutate();
      }}>
        <TaskPicker chosen={chosen} onChange={setChosen} />
        {create.isError ? <Notice tone="bad">{messageOf(create.error)}</Notice>
          : <p className="strong" role="status">{chosen.length ? `${chosen.length} ta savol tanlandi` : 'Kerakli savollarni belgilang.'}</p>}
        <div className="modal__acts">
          <Button type="submit" kind="primary" network busy={create.isPending} disabled={!chosen.length}>{create.isPending ? 'Yaratilmoqda' : "O'yin yaratish"}</Button>
          <Button onClick={onBack}>Orqaga</Button>
        </div>
      </form>
    </Modal>
  );
}
