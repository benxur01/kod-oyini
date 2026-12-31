import { useState, type KeyboardEvent } from 'react';
import { LETTERS, textLevel } from '../../ui/Choice';
import { Button, FieldNote } from '../../ui/controls';
import { Icon } from '../../ui/Icon';
import { Modal } from '../../ui/Modal';
import { CodeField } from './CodeField';
import { answerField, MAX_ANSWER, MAX_QUESTION, toggleCorrect, writeAnswer, type Fields, type Problems } from './fields';

interface ChoiceFormProps {
  fields: Fields;
  problems: Problems;
  onEdit(change: Partial<Fields>): void;
}

/** Test savoli o'yindagi ko'rinishida yoziladi: tepada savol, o'rtada kod, pastda javoblar. */
export function ChoiceForm({ fields, problems, onEdit }: ChoiceFormProps) {
  const { type, statement, codeBlock, answers } = fields;
  const [coding, setCoding] = useState(codeBlock.trim() !== '');
  const [removing, setRemoving] = useState(false);
  const removeCode = () => {
    setRemoving(false);
    setCoding(false);
    onEdit({ codeBlock: '' });
  };
  // Javob bir qatorda: Enter keyingi javobga o'tkazadi.
  const onEnter = (event: KeyboardEvent, slot: number) => {
    if (event.key !== 'Enter') return;
    event.preventDefault();
    document.getElementById(`javob-${slot + 1}`)?.focus();
  };
  return (
    <div className="sahna">
      <div className="sahna__savol">
        <label className="sr" htmlFor="savol">Savol</label>
        <textarea id="savol" className={`input sahna__matn sahna__matn--${textLevel(statement, [60, 130, 220])}`} rows={2} placeholder="Savolni shu yerga yozing" value={statement}
          aria-invalid={problems['statement'] ? true : undefined} aria-describedby="savol-izoh" onChange={event => onEdit({ statement: event.target.value })} />
        <div className="sahna__izoh">
          <FieldNote id="savol-izoh" error={problems['statement']} />
          <span className="sahna__son" aria-hidden="true">{statement.trim().length} / {MAX_QUESTION}</span>
        </div>
      </div>

      {coding ? (
        <div className="sahna__kod">
          <CodeField label="Savoldagi kod" hint="Savol bilan birga ko'rinadi, o'quvchi uni o'zgartirmaydi." value={codeBlock} error={problems['codeBlock']} onChange={code => onEdit({ codeBlock: code })} />
          <Button kind="link" icon="x" onClick={() => codeBlock.trim() ? setRemoving(true) : removeCode()}>Kodni olib tashlash</Button>
        </div>
      ) : (
        <div className="sahna__bosh"><Button icon="code" onClick={() => setCoding(true)}>Python kodi qo'shish</Button><p className="small">Masalan, "Bu kod nima chiqaradi?" savoli uchun.</p></div>
      )}

      <fieldset className="sahna__javoblar" aria-describedby="javoblar-izoh">
        <legend className="sr">Javoblar</legend>
        {answers.map(({ text, correct }, i) => {
          const fixed = type === 'TRUE_FALSE';
          const written = text.trim() !== '';
          const letter = LETTERS[i]!;
          const error = problems[answerField(i)];
          return (
            <div key={i} className={`yozuv answer--${letter.toLowerCase()} ${written ? '' : 'is-empty'}`}>
              <span className="answer__letter" aria-hidden="true">{letter}</span>
              {fixed ? <span className="yozuv__matn yozuv__matn--tayyor">{text}</span> : (
                <textarea id={`javob-${i}`} className="yozuv__matn" rows={1} value={text} aria-label={`${letter} javobi`} aria-invalid={error ? true : undefined}
                  aria-describedby={error ? `javob-${i}-xato` : undefined} placeholder={i < 2 ? 'Javobni yozing' : 'Javobni yozing (ixtiyoriy)'}
                  onKeyDown={event => onEnter(event, i)} onChange={event => onEdit({ answers: writeAnswer(fields, i, event.target.value.replace(/\n/g, ' ')) })} />
              )}
              {(written || fixed) && (
                <label className={`togribelgi ${correct ? 'is-on' : ''}`} title={correct ? "To'g'ri javob" : "To'g'ri deb belgilash"}>
                  <input type={fixed ? 'radio' : 'checkbox'} name="togri" checked={correct} aria-label={`${letter} javobi to'g'ri`} onChange={() => onEdit({ answers: toggleCorrect(fields, i) })} />
                  <Icon name="check" />
                </label>
              )}
              {error ? <FieldNote id={`javob-${i}-xato`} error={error} /> : text.length > MAX_ANSWER * 0.75 && <span className="yozuv__son" aria-hidden="true">{text.trim().length} / {MAX_ANSWER}</span>}
            </div>
          );
        })}
      </fieldset>
      <p className="sahna__maslahat small" id="javoblar-izoh">
        {type === 'TRUE_FALSE' ? "To'g'ri javobni belgi bilan tanlang." : "To'g'ri javobni belgi bilan tanlang. Bir nechtasi to'g'ri bo'lsa, o'quvchi shulardan birini tanlashi yetadi."}
      </p>

      {removing && (
        <Modal title="Kod olib tashlansinmi?" text="Savoldagi kod o'chadi. Buni qaytarib bo'lmaydi." onClose={() => setRemoving(false)}>
          <div className="modal__acts"><Button kind="danger" onClick={removeCode}>Olib tashlash</Button><Button onClick={() => setRemoving(false)}>Qoldirish</Button></div>
        </Modal>
      )}
    </div>
  );
}
