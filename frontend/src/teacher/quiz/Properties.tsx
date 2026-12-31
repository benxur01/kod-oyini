import { useState } from 'react';
import type { TaskType } from '../../api/types';
import { TYPE_NAMES } from '../../ui/Choice';
import { Button, IconButton } from '../../ui/controls';
import { Modal } from '../../ui/Modal';
import { CheckPanel } from './CheckPanel';
import { convert, isChoice, POINTS, timeName, timesOf } from './fields';
import type { Question, QuizEditor } from './store';

const TYPES = Object.keys(TYPE_NAMES).toSorted((a, b) => Number(a === 'CODE') - Number(b === 'CODE')) as TaskType[];

interface PropertiesProps {
  editor: QuizEditor;
  question: Question;
  index: number;
  count: number;
  full: boolean;
  /** Boshqa savolning yechimi tekshirilyapti */
  occupied: boolean;
  onDuplicate(): void;
  onDelete(): void;
}

/** O'ng ustun: tanlangan savolning turi, vaqti, bali va u bilan bajariladigan amallar. */
export function Properties({ editor, question, index, count, full, occupied, onDuplicate, onDelete }: PropertiesProps) {
  const { key, fields, status } = question;
  const [changing, setChanging] = useState<{ type: TaskType; lost: string[] } | null>(null);
  const [applied, setApplied] = useState('');
  const choice = isChoice(fields.type);

  const chooseType = (type: TaskType) => {
    const { lost } = convert(fields, type);
    if (lost.length) setChanging({ type, lost });
    else editor.changeType(key, type);
  };
  const applyTime = () => {
    const changed = editor.applyTime(key);
    const time = timeName(fields.timeLimitSeconds);
    const which = choice ? "Test va to'g'ri/noto'g'ri savollari" : 'Kod savollari';
    setApplied(changed ? `${which}: yana ${changed} tasiga ${time} qo'yildi.` : `${which}da vaqt allaqachon ${time}.`);
  };
  return (
    <aside className="xossa" aria-label="Savol sozlamalari">
      {!choice && <CheckPanel question={question} occupied={occupied} onCheck={() => void editor.check(key)} />}
      <div className="card xossa__karta" inert={status === 'recovery'}>
        <div className="field">
          <label className="field__label" htmlFor="turi">Savol turi</label>
          <select className="input" id="turi" value={fields.type} onChange={event => chooseType(event.target.value as TaskType)}>
            {TYPES.map(type => <option key={type} value={type}>{TYPE_NAMES[type]}</option>)}
          </select>
        </div>
        <div className="field">
          <label className="field__label" htmlFor="vaqt">Vaqt</label>
          <select className="input" id="vaqt" value={fields.timeLimitSeconds} onChange={event => { setApplied(''); editor.edit(key, { timeLimitSeconds: Number(event.target.value) }); }}>
            {timesOf(fields).map(seconds => <option key={seconds} value={seconds}>{timeName(seconds)}</option>)}
          </select>
          <Button kind="link" className="xossa__hammaga" onClick={applyTime}>{choice ? "Hamma test savoliga qo'llash" : "Hamma kod savoliga qo'llash"}</Button>
          <p className={applied ? 'small strong' : 'sr'} role="status">{applied}</p>
        </div>
        <fieldset className="ballar">
          <legend className="field__label">Ball</legend>
          {POINTS.map(({ mode, name, text }) => (
            <label key={mode} className="ball">
              <input type="radio" name="ball" checked={fields.points === mode} onChange={() => editor.edit(key, { points: mode })} />
              <b>{name}</b><span className="ball__matn">{text}</span>
            </label>
          ))}
          {!choice && <p className="small muted">Kod qisman to'g'ri bo'lsa, 300 gacha (2 baravarda 600 gacha).</p>}
        </fieldset>
      </div>
      <div className="xossa__amallar">
        {count > 1 && (
          <div className="row"><span className="strong small">Tartib</span>
            <IconButton icon="up" label="Savolni oldinga surish" disabled={index === 0} onClick={() => editor.move(key, index - 1)} />
            <IconButton icon="down" label="Savolni keyinga surish" disabled={index >= count - 1} onClick={() => editor.move(key, index + 1)} />
          </div>
        )}
        <Button icon="copy" disabled={full} onClick={onDuplicate}>Nusxalash</Button>
        <Button icon="trash" onClick={onDelete}>O'chirish</Button>
      </div>
      {changing && (
        <Modal title="Savol turi almashsinmi?" text={`"${TYPE_NAMES[changing.type]}" turida bular qolmaydi: ${changing.lost.join(', ')}. Qolgani saqlanadi.`} onClose={() => setChanging(null)}>
          <div className="modal__acts">
            <Button kind="danger" onClick={() => { setChanging(null); editor.changeType(key, changing.type); }}>Almashtirish</Button><Button onClick={() => setChanging(null)}>Qoldirish</Button>
          </div>
        </Modal>
      )}
    </aside>
  );
}
