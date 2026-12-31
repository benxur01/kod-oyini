import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { useNavigate } from 'react-router';
import { ApiError, messageOf } from '../api/http';
import type { Quiz } from '../api/types';
import { storage } from '../lib/storage';
import { Button, Input } from '../ui/controls';
import { EmptyState, Notice } from '../ui/display';
import { Menu } from '../ui/Menu';
import { Modal } from '../ui/Modal';
import { teacherApi } from './api';
import { DeleteDialog } from './DeleteDialog';
import { forgetQuiz } from './quiz/drafts';
import { fromTask } from './quiz/fields';
import { Preview } from './quiz/Preview';

export interface Message {
  tone: 'ok' | 'bad';
  text: string;
}

interface QuizMenuProps {
  quiz: { id: string; title: string; taskCount: number };
  notify(message: Message): void;
  onCopied(copy: Quiz): void;
  onDeleted(): void;
}

const useRefresh = () => {
  const queries = useQueryClient();
  return (...keys: string[]) => Promise.all(keys.map(key => queries.invalidateQueries({ queryKey: [key] })));
};

/** O'yin ustidagi amallar: ro'yxatdagi kartada ham, o'yinning o'z sahifasida ham bir xil. */
export function QuizMenu({ quiz: { id, title, taskCount }, notify, onCopied, onDeleted }: QuizMenuProps) {
  const navigate = useNavigate();
  const refresh = useRefresh();
  const [dialog, setDialog] = useState<'rename' | 'try' | 'delete' | null>(null);
  // Javobi yo'qolgan nusxalash qayta bosilsa, ikkinchi nusxa paydo bo'lmaydi. Nusxa olingach kalit almashadi.
  const [key, setKey] = useState(() => crypto.randomUUID());
  const copy = useMutation({
    mutationFn: () => teacherApi.copyQuiz(id, key),
    async onSuccess(made) {
      setKey(crypto.randomUUID());
      await refresh('quizzes');
      notify({ tone: 'ok', text: `Nusxa tayyor: ${made.title}` });
      onCopied(made);
    },
    onError: error => notify({ tone: 'bad', text: `Nusxa olinmadi. ${messageOf(error)}` }),
  });
  const close = () => setDialog(null);
  return (
    <>
      <Menu label={`Amallar: ${title}`} items={[
        { label: 'Tahrirlash', icon: 'pencil', network: true, onSelect: () => void navigate(`/oqituvchi/muharrir/${id}`) },
        { label: 'Nusxalash', icon: 'copy', network: true, disabled: copy.isPending, onSelect: () => copy.mutate() },
        { label: "Nomini o'zgartirish", icon: 'title', network: true, onSelect: () => setDialog('rename') },
        { label: "Sinab ko'rish", icon: 'eye', network: true, disabled: taskCount === 0, onSelect: () => setDialog('try') },
        { label: "O'chirish", icon: 'trash', danger: true, network: true, onSelect: () => setDialog('delete') },
      ]} />
      {dialog === 'rename' && <RenameDialog id={id} title={title} onClose={close} />}
      {dialog === 'try' && <TryDialog quizId={id} onClose={close} />}
      {dialog === 'delete' && (
        <DeleteDialog title={`"${title}" o'chirilsinmi?`} text="Hamma savollari ham o'chadi, buni qaytarib bo'lmaydi. O'tgan o'yinlarning hisobotlari qoladi."
          remove={async () => {
            await teacherApi.deleteQuiz(id);
            forgetQuiz(storage, id);
            await refresh('quizzes');
            onDeleted();
          }} onClose={close} />
      )}
    </>
  );
}

function RenameDialog({ id, title, onClose }: { id: string; title: string; onClose(): void }) {
  const refresh = useRefresh();
  const [text, setText] = useState(title);
  const save = useMutation({
    mutationFn: () => teacherApi.renameQuiz(id, text.trim()),
    async onSuccess() {
      await refresh('quizzes', 'quiz');
      onClose();
    },
  });
  const problem = save.error instanceof ApiError ? save.error.fields['title'] : undefined;
  return (
    <Modal title="Nomini o'zgartirish" onClose={onClose}>
      <form className="stack" noValidate onSubmit={event => {
        event.preventDefault();
        if (text.trim() && !save.isPending) save.mutate();
      }}>
        <Input id="yangi-nom" label="Nomi" maxLength={80} autoComplete="off" value={text} error={problem} hint={`${text.length} / 80`} onChange={event => setText(event.target.value)} />
        {save.isError && !problem && <Notice tone="bad">{messageOf(save.error)}</Notice>}
        <div className="modal__acts">
          <Button type="submit" kind="primary" network busy={save.isPending} disabled={!text.trim()}>Saqlash</Button><Button onClick={onClose}>Bekor qilish</Button>
        </div>
      </form>
    </Modal>
  );
}

/** "Sinab ko'rish": xona ochilmaydi, muharrirdagi "Ko'rish" ning o'zi. */
export function TryDialog({ quizId, onClose }: { quizId: string; onClose(): void }) {
  const quiz = useQuery({ queryKey: ['quiz', quizId], queryFn: () => teacherApi.quiz(quizId), staleTime: 0, refetchOnWindowFocus: false });
  if (quiz.data) return <Preview questions={quiz.data.tasks.map(task => ({ fields: fromTask(task) }))} initial={0} closeLabel="Yopish" onClose={onClose} />;
  return (
    <Modal title="Sinab ko'rish" onClose={onClose}>
      {quiz.isError ? (
        <EmptyState icon="warn" error title="O'yin ochilmadi" text={messageOf(quiz.error)}>
          <Button kind="primary" icon="refresh" network onClick={() => void quiz.refetch()}>Qayta urinish</Button>
        </EmptyState>
      ) : <EmptyState busy title="Ochilmoqda" />}
      <div className="modal__acts"><Button onClick={onClose}>Yopish</Button></div>
    </Modal>
  );
}
