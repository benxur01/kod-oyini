import { useMutation } from '@tanstack/react-query';
import { useState } from 'react';
import { ApiError, messageOf } from '../../api/http';
import { TYPE_NAMES } from '../../ui/Choice';
import { Button, Input, TextArea } from '../../ui/controls';
import { Notice } from '../../ui/display';
import { Modal } from '../../ui/Modal';
import { nameOf } from './SlideList';
import { DEFAULT_TITLE, type EditorState, type Question, type QuizEditor } from './store';

const MAX_TITLE = 80;
const MAX_DESCRIPTION = 500;

/** O'yin nomi, tavsifi va o'chirish. */
export function SettingsDialog({ editor, state, onSaved, onDelete, onClose }:
  { editor: QuizEditor; state: EditorState; onSaved(): void; onDelete(): void; onClose(): void }) {
  // Vaqtincha qo'yilgan nom maydonga yozib qo'yilmaydi: o'qituvchi uni o'chirib o'tirmasin.
  const [title, setTitle] = useState(state.title === DEFAULT_TITLE ? '' : state.title);
  const [description, setDescription] = useState(state.description);
  const save = useMutation({ mutationFn: () => editor.describe(title.trim() || DEFAULT_TITLE, description.trim()), onSuccess: onSaved });
  const errors = save.error instanceof ApiError ? save.error.fields : {};
  return (
    <Modal title="O'yin sozlamalari" onClose={onClose}>
      <form className="stack" noValidate onSubmit={event => {
        event.preventDefault();
        if (!save.isPending) save.mutate();
      }}>
        <Input id="oyin-nomi" label="Nomi" maxLength={MAX_TITLE} autoComplete="off" placeholder={DEFAULT_TITLE} value={title} error={errors['title']}
          hint={`${title.length} / ${MAX_TITLE}`} onChange={event => setTitle(event.target.value)} />
        <TextArea id="oyin-tavsifi" label="Tavsif (ixtiyoriy)" rows={3} maxLength={MAX_DESCRIPTION} placeholder="Masalan, 8-sinf, ro'yxatlar mavzusidan keyin" value={description}
          error={errors['description']} hint={`Faqat o'zingiz ko'rasiz. ${description.length} / ${MAX_DESCRIPTION}`} onChange={event => setDescription(event.target.value)} />
        {save.isError && !Object.keys(errors).length && <Notice tone="bad">{messageOf(save.error)}</Notice>}
        <div className="modal__acts">
          <Button type="submit" kind="primary" network busy={save.isPending}>Tayyor</Button><Button onClick={onClose}>Bekor qilish</Button>
          <Button kind="link" icon="trash" network onClick={onDelete}>O'yinni o'chirish</Button>
        </div>
      </form>
    </Modal>
  );
}

/** Saqlash bosildi, lekin ba'zi savollarni o'ynab bo'lmaydi. Har birining aniq sababi va o'sha savolga o'tkazadigan tugma. */
export function IncompleteDialog({ issues, total, onFix, onLeave, onClose }:
  { issues: { question: Question; index: number; reasons: string[] }[]; total: number; onFix(question: Question): void; onLeave(): void; onClose(): void }) {
  const ready = total - issues.length;
  return (
    <Modal title={total ? 'Bu o\'yin hali tayyor emas' : "O'yinda savol yo'q"} wide className="modal--toliqmas" onClose={onClose}
      text={total ? `${issues.length} ta savolda nimadir yetishmayapti. O'yinda faqat to'liq savollar chiqadi${ready ? `, hozircha ${ready} tasi tayyor` : ''}.` : "Kamida bitta savol qo'shing."}>
      <div className="chala">
        {issues.length > 0 && (
          <ol className="chala__royxat">
            {issues.map(({ question, index, reasons }, i) => (
              <li key={question.key} className="chala__savol">
                <div className="chala__matn">
                  <p className="small strong">{index + 1}-savol, {TYPE_NAMES[question.fields.type]}</p>
                  <p className="chala__nom">{nameOf(question)}</p>
                  <ul className="chala__sabab">{reasons.map(reason => <li key={reason}>{reason}</li>)}</ul>
                </div>
                <Button data-birinchi={i ? undefined : true} aria-label={`${index + 1}-savolni tuzatish`} onClick={() => onFix(question)}>Tuzatish</Button>
              </li>
            ))}
          </ol>
        )}
        <div className="modal__acts"><Button onClick={onClose}>Tahrirga qaytish</Button><Button kind="link" onClick={onLeave}>Qoralama bo'lib qolsin</Button></div>
      </div>
    </Modal>
  );
}

interface ReadyDialogProps {
  state: EditorState;
  starting: boolean;
  error: string;
  onStart(): void;
  onTry(): void;
  onRename(): void;
  onDone(): void;
  onClose(): void;
}

export function ReadyDialog({ state, starting, error, onStart, onTry, onRename, onDone, onClose }: ReadyDialogProps) {
  const { title, questions } = state;
  return (
    <Modal title="O'yin tayyor" text={`"${title}" saqlandi: ${questions.length} ta savol.`} className="modal--tayyor-oyin" onClose={onClose}>
      <div className="stack">
        {title === DEFAULT_TITLE && <p>O'yinga hali nom berilmagan. <Button kind="link" onClick={onRename}>Nom berish</Button></p>}
        {error && <Notice tone="bad">{error}</Notice>}
        <div className="tayyor__katta">
          <Button kind="primary" big icon="play" network busy={starting} data-birinchi onClick={onStart}>Jonli boshlash</Button>
          <Button big icon="eye" onClick={onTry}>Sinab ko'rish</Button>
        </div>
        <p className="small muted">Jonli boshlash PIN kodli xona ochadi. Sinab ko'rishda o'yin boshlanmaydi, faqat ekranlar ko'rinadi.</p>
        <div className="modal__acts"><Button onClick={onClose}>Muharrirga qaytish</Button><Button onClick={onDone}>Tayyor</Button></div>
      </div>
    </Modal>
  );
}
