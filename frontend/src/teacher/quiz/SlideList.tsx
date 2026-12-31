import { useEffect, useRef, useState, type KeyboardEvent } from 'react';
import { LETTERS, SHORT_TYPES } from '../../ui/Choice';
import { Button, IconButton } from '../../ui/controls';
import { Icon } from '../../ui/Icon';
import { isChoice, isUntouched, writtenAnswers } from './fields';
import type { Question, QuizEditor, Status } from './store';

export const nameOf = ({ fields }: Pick<Question, 'fields'>): string =>
  isChoice(fields.type) ? fields.statement.trim().replace(/\s+/g, ' ') || 'Savol yozilmagan' : fields.title.trim() || 'Nomsiz savol';

/** Belgi faqat e'tibor kerak bo'lgan savolda turadi. */
const MARKS: Partial<Record<Status, string>> = {
  failed: 'saqlanmadi', invalid: "to'g'rilash kerak", draft: 'qoralama', conflict: 'tanlov kerak', gone: 'tanlov kerak', recovery: 'saqlanmagan tahrir bor',
};

interface SlideListProps {
  editor: QuizEditor;
  questions: readonly Question[];
  current: string | null;
  full: boolean;
  onSelect(key: string): void;
  /** @param top tugma ekranning qayerida: panel shu balandlikda ochiladi */
  onAdd(top: number): void;
  onDuplicate(question: Question): void;
  onDelete(question: Question): void;
}

/** Chap ustun: har savol kichik ekran ko'rinishida. Tor oynada tepada, yonma-yon turadi. */
export function SlideList({ editor, questions, current, full, onSelect, onAdd, onDuplicate, onDelete }: SlideListProps) {
  const list = useRef<HTMLOListElement>(null);
  const [dragged, setDragged] = useState<string | null>(null);
  const [moved, setMoved] = useState('');
  const latest = useRef(questions);
  useEffect(() => { latest.current = questions; });
  useEffect(() => { list.current?.querySelector('[aria-current]')?.scrollIntoView({ block: 'nearest', inline: 'nearest' }); }, [current]);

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
      const boxes = [...list.current?.children ?? []].map(row => row.getBoundingClientRect());
      const sideways = boxes.length > 1 && boxes[0]!.top === boxes[1]!.top;
      const from = latest.current.findIndex(question => question.key === dragged);
      const to = boxes.filter((box, i) => i !== from
        && (sideways ? box.left + box.width / 2 < event.clientX : box.top + box.height / 2 < event.clientY)).length;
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
    const step = { ArrowUp: -1, ArrowLeft: -1, ArrowDown: 1, ArrowRight: 1 }[event.key];
    if (!step) return;
    event.preventDefault();
    move(question, index + step);
  };

  return (
    <nav className="slides" aria-label="Savollar">
      <ol ref={list} className="slides__list">
        {questions.map((question, i) => {
          const { type } = question.fields;
          const mark = question.status === 'draft' && isUntouched(question.fields) ? undefined : MARKS[question.status];
          const selected = question.key === current;
          return (
            <li key={question.key} className={`slides__item ${question.key === dragged ? 'is-dragged' : ''}`}>
              <p className="slides__top" aria-hidden="true"><b>{i + 1}</b><span>{SHORT_TYPES[type]}</span>
                {mark && <span className={`slides__mark ${question.status === 'draft' ? '' : 'slides__mark--bad'}`} title={mark}><Icon name={question.status === 'draft' ? 'pencil' : 'alert'} /></span>}
              </p>
              <div className="slides__row">
                <button type="button" className="slide" aria-current={selected || undefined} onClick={() => onSelect(question.key)}
                  aria-label={`${i + 1}-savol: ${nameOf(question)}. ${SHORT_TYPES[type]}${mark ? `, ${mark}` : ''}`}>
                  <span className="slide__name">{nameOf(question)}</span>
                  <span className="slide__mid"><span className="slide__time">{question.fields.timeLimitSeconds}</span>
                    {(type === 'CODE' || question.fields.codeBlock.trim()) && <Icon name="code" />}</span>
                  {type !== 'CODE' && <MiniAnswers question={question} />}
                </button>
                <div className="slides__acts">
                  {questions.length > 1 && (
                    <button type="button" className="qgrip" title="Surish: ushlab torting yoki strelkalarni bosing"
                      aria-label={`${nameOf(question)}, ${i + 1}-o'rin. Strelkalar bilan suring`}
                      onPointerDown={event => { if (event.button === 0) setDragged(question.key); }} onKeyDown={event => onKey(event, question, i)}>
                      <Icon name="grip" />
                    </button>
                  )}
                  {selected && (
                    <>
                      <IconButton icon="copy" label={`${i + 1}-savoldan nusxa olish`} disabled={full} onClick={() => onDuplicate(question)} />
                      <IconButton icon="trash" label={`${i + 1}-savolni o'chirish`} onClick={() => onDelete(question)} />
                    </>
                  )}
                </div>
              </div>
            </li>
          );
        })}
      </ol>
      <p className="sr" role="status">{moved}</p>
      <div className="slides__add">
        <Button kind="primary" icon="plus" block disabled={full} onClick={event => onAdd(event.currentTarget.getBoundingClientRect().top)}>Qo'shish</Button>
        {full && <p className="muted small">O'yinda ko'pi bilan 50 ta savol bo'ladi.</p>}
      </div>
    </nav>
  );
}

function MiniAnswers({ question: { fields } }: { question: Question }) {
  const written = writtenAnswers(fields);
  const slots = fields.type === 'TRUE_FALSE' ? 2 : 4;
  return (
    <span className="slide__answers">
      {Array.from({ length: slots }, (_, i) => {
        const answer = written.find(({ slot }) => slot === i);
        return <i key={i} className={answer ? `answer--${LETTERS[i]!.toLowerCase()}` : 'is-empty'}>{answer?.correct && <Icon name="check" />}</i>;
      })}
    </span>
  );
}
