import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { AnswerView } from '../../student/AnswerScreen';
import { PointsSticker, TimeDial, TYPE_NAMES } from '../../ui/Choice';
import { CodeBlock, Output } from '../../ui/Code';
import { Button } from '../../ui/controls';
import { PinDisplay, Sticker } from '../../ui/display';
import { Modal } from '../../ui/Modal';
import type { Background, Size } from '../../ui/surface';
import { TimerBar, TimerRing } from '../../ui/Timer';
import { AnswerCount, ChoiceBoard, CodeBoard } from '../Question';
import { isChoice, writtenAnswers, type Fields } from './fields';
import { nameOf } from './SlideList';
import type { Question } from './store';

const SAMPLE = { nickname: 'Madina', score: 1850, players: 24, submitted: 9, pin: '123456' };

/** Proyektor va telefon yonma-yon. Faqat brauzerda: o'yin yaratilmaydi, hech narsa yuborilmaydi. */
export function Preview({ questions, initial, closeLabel = 'Tahrirga qaytish', onClose }:
  { questions: readonly Pick<Question, 'fields'>[]; initial: number; closeLabel?: string; onClose(): void }) {
  const [index, setIndex] = useState(Math.max(0, initial));
  const question = questions[index];
  if (!question) return null;
  const { fields } = question;
  const total = questions.length;
  return (
    <Modal title="Ko'rish" className="modal--toliq" onClose={onClose}>
      <div className="korish">
        <p className="korish__qaysi" role="status"><b>{index + 1} / {total}</b> {TYPE_NAMES[fields.type]}: {nameOf(question)}</p>
        <div className="korish__ekranlar">
          <Screen key={String(isChoice(fields.type))} name="Proyektor" size="proyektor" background={isChoice(fields.type) ? 'calm' : 'sky'} width={1280} height={720}><Projector fields={fields} index={index} total={total} /></Screen>
          <Screen name="O'quvchi telefoni" size="telefon" background="calm" width={375} height={720}><Phone fields={fields} index={index} total={total} /></Screen>
        </div>
        <div className="modal__acts korish__tugmalar">
          <Button icon="left" disabled={index === 0} onClick={() => setIndex(index - 1)}>Oldingi savol</Button>
          <Button iconEnd="right" disabled={index + 1 >= total} onClick={() => setIndex(index + 1)}>Keyingi savol</Button>
          <Button kind="primary" onClick={onClose}>{closeLabel}</Button>
        </div>
      </div>
    </Modal>
  );
}

/** Chala savolda bo'sh joylar nima ekani yozib qo'yiladi. */
function shown(fields: Fields) {
  const answers = writtenAnswers(fields).map(({ text }) => text.trim());
  return {
    type: fields.type as 'QUIZ' | 'TRUE_FALSE', points: fields.points, statement: fields.statement.trim() || 'Savol hali yozilmagan',
    codeBlock: fields.codeBlock.trim() ? fields.codeBlock : '', answers: answers.length ? answers : ['Javob yozilmagan', 'Javob yozilmagan'],
    timeLimitSeconds: fields.timeLimitSeconds,
  };
}

const codeOf = (fields: Fields) => ({ ...fields, title: fields.title.trim() || 'Nomsiz savol', statement: fields.statement.trim() || 'Shart hali yozilmagan' });

function Projector({ fields, index, total }: { fields: Fields; index: number; total: number }) {
  const time = fields.timeLimitSeconds * 1000;
  const choice = isChoice(fields.type);
  return (
    <div className={`page stage question ${choice ? 'question--test' : ''}`}>
      <header className="stage__head">
        <div className="stage__title"><Sticker color="yellow" className="tilt-l sticker--xl">{index + 1}-savol / {total}</Sticker><PointsSticker mode={fields.points} className="tilt-r sticker--xl" /></div>
        <div className="stage__acts"><PinDisplay pin={SAMPLE.pin} small /><Button kind="primary" iconEnd="right">Savolni tugatish</Button></div>
      </header>
      <main className="stage__main">
        {choice ? <ChoiceBoard task={shown(fields)} time={<TimeDial left={time} total={time} />} count={<AnswerCount submitted={SAMPLE.submitted} players={SAMPLE.players} />} />
          : <CodeBoard task={codeOf(fields)} time={<TimerBar left={time} total={time} done={false} />} />}
      </main>
    </div>
  );
}

function Phone({ fields, index, total }: { fields: Fields; index: number; total: number }) {
  const time = fields.timeLimitSeconds * 1000;
  if (isChoice(fields.type)) {
    return (
      <div className="page student tanlov">
        <AnswerView index={index} total={total} nickname={SAMPLE.nickname} score={SAMPLE.score} task={shown(fields)} left={time} chosen={null} onAnswer={() => undefined} />
      </div>
    );
  }
  const task = codeOf(fields);
  return (
    <div className="page student code">
      <header className="codehead"><div className="codehead__in"><p className="codehead__n"><b>{index + 1} / {total}</b></p><p className="codehead__score"><b>{SAMPLE.score}</b> ball</p><TimerRing left={time} total={time} /></div></header>
      <main className="codewrap">
        <PointsSticker mode={task.points} />
        <h1 className="h1">{task.title}</h1><p className="codewrap__text">{task.statement}</p>
        <CodeBlock code={`${task.starterCode}\n`} label="Python kodi" />
        <section className="stack-s"><h2 className="strong">Tekshiruv kodi</h2><CodeBlock code={task.sampleCheck} label="Tekshiruv kodi" /></section>
        <section className="stack-s"><h2 className="strong">Kutilgan natija</h2><Output label="Kutilgan natija">{task.sampleOutput || ' '}</Output></section>
      </main>
      <footer className="actions"><div className="actions__in">
        <Button className="a-try" icon="play">Sinab ko'rish</Button><Button className="a-send" kind="primary" icon="send">Javobni yuborish</Button><Button className="a-skip">O'tkazib yuborish</Button>
      </div></footer>
    </div>
  );
}

/**
 * Haqiqiy o'lchamdagi ekran, joyiga qarab kichraytirilgan. Uslublar oyna kengligi va `html` shrift o'lchamiga
 * bog'liq bo'lgani uchun alohida `iframe` hujjatiga chiziladi: skript ham, so'rov ham yo'q, bosib bo'lmaydi.
 */
function Screen({ name, size, background, width, height, children }:
  { name: string; size: Size; background: Background; width: number; height: number; children: ReactNode }) {
  const box = useRef<HTMLDivElement>(null);
  const [scale, setScale] = useState(0);
  const [body, setBody] = useState<HTMLElement | null>(null);
  useEffect(() => {
    if (!box.current) return;
    const watcher = new ResizeObserver(([entry]) => { if (entry) setScale(entry.contentRect.width / width); });
    watcher.observe(box.current);
    return () => watcher.disconnect();
  }, [width]);
  const prepare = useCallback((frame: HTMLIFrameElement) => {
    const page = frame.contentDocument;
    if (!page) return;
    document.querySelectorAll('link[rel="stylesheet"], style').forEach(style => page.head.append(style.cloneNode(true)));
    page.documentElement.lang = 'uz';
    page.documentElement.dataset.yuza = size;
    page.body.inert = true;
    page.body.dataset.fon = background;
    setBody(page.body);
  }, [size, background]);
  return (
    <figure className={`korish__ekran korish__ekran--${size}`}>
      <figcaption className="strong small">{name}</figcaption>
      <div ref={box} className="korish__oyna" style={{ aspectRatio: `${width} / ${height}` }}>
        {/* oxlint-disable-next-line react/iframe-missing-sandbox -- ichida faqat shu yerdagi matn, skript yo'q; `sandbox` da portal hodisalari konsolga xato yozadi */}
        <iframe title={name} srcDoc="<!doctype html><html><head></head><body></body></html>" tabIndex={-1} width={width} height={height}
          style={{ transform: `scale(${scale})` }} onLoad={event => prepare(event.currentTarget)} />
      </div>
      {body && createPortal(children, body)}
    </figure>
  );
}
