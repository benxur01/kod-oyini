import { useEffect, useRef, useState, type KeyboardEvent } from 'react';
import { Button } from '../../ui/controls';
import { Icon } from '../../ui/Icon';
import type { Question, QuizEditor, Status } from './store';

export const nameOf = (question: Question): string => question.fields.title.trim() || 'Nomsiz savol';

/** Ro'yxatda belgi faqat e'tibor kerak bo'lgan savolda turadi. */
const MARKS: Partial<Record<Status, string>> = {
  failed: 'saqlanmadi', invalid: "to'g'rilash kerak", draft: 'qoralama', conflict: 'tanlov kerak', gone: 'tanlov kerak', recovery: 'saqlanmagan tahrir bor',
};

interface QuestionListProps {
  editor: QuizEditor;
  questions: readonly Question[];
  current: string | null;
  full: boolean;
  onSelect(key: string): void;
  onAdd(): void;
  onImport(): void;
  onDeleteQuiz(): void;
}

export function QuestionList({ editor, questions, current, full, onSelect, onAdd, onImport, onDeleteQuiz }: QuestionListProps) {
  const list = useRef<HTMLOListElement>(null);
  const [dragged, setDragged] = useState<string | null>(null);
  const [moved, setMoved] = useState('');
  const latest = useRef(questions);
  useEffect(() => { latest.current = questions; });

  const move = (question: Question, to: number) => {
    editor.move(question.key, to);
    const place = editor.getState().questions.findIndex(other => other.key === question.key) + 1;
    setMoved(`${nameOf(question)}: ${place}-o'rin`);
  };

  // Sichqoncha va barmoq uchun bir xil: tutqichdan ushlab suriladi. Suriladigan qator DOM da ko'chib yuradi,
  // shuning uchun hodisalar oynadan tinglanadi.
  useEffect(() => {
    if (dragged === null) return;
    const follow = (event: PointerEvent) => {
      const rows = [...list.current?.children ?? []];
      const from = latest.current.findIndex(question => question.key === dragged);
      const to = rows.filter((row, i) => {
        const { top, height } = row.getBoundingClientRect();
        return i !== from && top + height / 2 < event.clientY;
      }).length;
      if (to !== from) editor.move(dragged, to);
    };
    const drop = () => setDragged(null);
    window.addEventListener('pointermove', follow);
    window.addEventListener('pointerup', drop);
    window.addEventListener('pointercancel', drop);
    return () => {
      window.removeEventListener('pointermove', follow);
      window.removeEventListener('pointerup', drop);
      window.removeEventListener('pointercancel', drop);
    };
  }, [dragged, editor]);

  const onKey = (event: KeyboardEvent, question: Question, index: number) => {
    const step = { ArrowUp: -1, ArrowDown: 1 }[event.key];
    if (!step) return;
    event.preventDefault();
    move(question, index + step);
  };

  return (
    <nav className="qlist card" aria-label="Savollar">
      <p className="strong">{questions.length ? `Savollar, ${questions.length} ta` : 'Savollar'}</p>
      {questions.length ? (
        <ol ref={list}>
          {questions.map((question, i) => {
            const mark = MARKS[question.status];
            return (
              <li key={question.key} className={`qrow ${question.key === dragged ? 'is-dragged' : ''}`}>
                <button type="button" className="qitem" aria-current={question.key === current || undefined} onClick={() => onSelect(question.key)}>
                  <span className="qitem__n">{i + 1}</span><span className="qitem__name">{nameOf(question)}</span>
                  {mark && <span className={`qitem__mark ${question.status === 'draft' ? '' : 'qitem__mark--bad'}`} title={mark}><Icon name={question.status === 'draft' ? 'pencil' : 'alert'} /><span className="sr">, {mark}</span></span>}
                </button>
                {question.id !== null && questions.length > 1 && (
                  <button type="button" className="qgrip" title="Surish: ushlab torting yoki strelkalarni bosing"
                    aria-label={`${nameOf(question)}, ${i + 1}-o'rin. Strelkalar bilan suring`}
                    onPointerDown={event => { if (event.button === 0) setDragged(question.key); }} onKeyDown={event => onKey(event, question, i)}>
                    <Icon name="grip" />
                  </button>
                )}
              </li>
            );
          })}
        </ol>
      ) : <p className="muted small">Birinchi savolni qo'shing, u shu yerda chiqadi.</p>}
      <p className="sr" role="status">{moved}</p>
      {questions.length > 0 && (
        <>
          <Button icon="plus" block disabled={full} onClick={onAdd}>Savol qo'shish</Button>
          <Button block network disabled={full} onClick={onImport}>Tayyor topshiriqlar</Button>
        </>
      )}
      {full && <p className="muted small">O'yinda ko'pi bilan 50 ta savol bo'ladi.</p>}
      <Button kind="link" icon="trash" network onClick={onDeleteQuiz}>O'yinni o'chirish</Button>
    </nav>
  );
}
