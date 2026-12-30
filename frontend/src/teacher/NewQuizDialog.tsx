import { useMutation } from '@tanstack/react-query';
import { useState } from 'react';
import { ApiError, messageOf } from '../api/http';
import type { Quiz } from '../api/types';
import { Button, Input } from '../ui/controls';
import { Notice } from '../ui/display';
import { Modal } from '../ui/Modal';
import { teacherApi } from './api';
import { TaskPicker } from './TaskPicker';

/** Topshiriq tanlanmasa o'yin bo'sh yaratiladi: savollarni o'qituvchi muharrirda o'zi yozadi. */
export function NewQuizDialog({ onClose, onCreated }: { onClose(): void; onCreated(quiz: Quiz, empty: boolean): void }) {
  const [title, setTitle] = useState('');
  const [chosen, setChosen] = useState<string[]>([]);
  const create = useMutation({
    mutationFn: () => teacherApi.createQuiz(title.trim(), chosen),
    onSuccess: quiz => onCreated(quiz, !chosen.length),
  });
  const titleError = create.error instanceof ApiError ? create.error.fields['title'] : undefined;

  return (
    <Modal title="Yangi o'yin" wide onClose={onClose}>
      <form className="modal__form" noValidate onSubmit={event => {
        event.preventDefault();
        if (title.trim() && !create.isPending) create.mutate();
      }}>
        <Input id="nom" label="O'yin nomi" maxLength={80} autoComplete="off" placeholder="Masalan, Klass metodlari" value={title} error={titleError}
          onChange={event => setTitle(event.target.value)} />
        <TaskPicker chosen={chosen} onChange={setChosen} />
        {create.isError && !titleError ? <Notice tone="bad">{messageOf(create.error)}</Notice>
          : <p className="strong" role="status">{chosen.length ? `${chosen.length} ta savol tanlandi` : "Tanlamasangiz, bo'sh o'yin ochiladi. Savollarni o'zingiz yozasiz."}</p>}
        <div className="modal__acts">
          <Button type="submit" kind="primary" network busy={create.isPending} disabled={!title.trim()}>
            {create.isPending ? 'Yaratilmoqda' : chosen.length ? "O'yin yaratish" : "Bo'sh o'yin yaratish"}
          </Button>
          <Button onClick={onClose}>Bekor qilish</Button>
        </div>
      </form>
    </Modal>
  );
}
