import { useEffect, useRef, type ReactNode } from 'react';
import { timeText } from '../../lib/format';
import { Button, IconButton, Input, TextArea } from '../../ui/controls';
import { Icon } from '../../ui/Icon';
import { CheckPanel } from './CheckPanel';
import { CodeField } from './CodeField';
import { isUntouched, missingFields, problemsOf, type Fields, type Problems } from './fields';
import { HiddenTests } from './HiddenTests';
import { isOutdated, type Question, type QuizEditor } from './store';

const TIMES = [30, 60, 120, 180, 300, 600];
const timeName = (seconds: number) => {
  const minutes = Math.floor(seconds / 60);
  return [minutes && `${minutes} daqiqa`, seconds % 60 && `${seconds % 60} soniya`].filter(Boolean).join(' ');
};

interface QuestionFormProps {
  editor: QuizEditor;
  question: Question;
  index: number;
  /** Serverdagi savollar soni: tartib faqat ular orasida almashadi. */
  movable: number;
  occupied: boolean;
  onDelete(): void;
}

/** Bitta savol: o'rtada maydonlar, o'ngda tekshiruv, vaqt va ball. Savol almashsa `key` bilan qaytadan yasaladi. */
export function QuestionForm({ editor, question, index, movable, occupied, onDelete }: QuestionFormProps) {
  const { key, fields, status, check } = question;
  const edit = (change: Partial<Fields>) => editor.edit(key, change);
  const problems = visibleProblems(question);
  const results = check.state === 'done' && check.result.status === 'GRADED' && !isOutdated(question) ? check.result.tests : null;
  const saved = question.id !== null && status !== 'gone';
  const blank = useRef(question.id === null && isUntouched(fields));
  useEffect(() => { if (blank.current) document.getElementById('savol-nomi')?.focus(); }, []);
  return (
    <>
      <form className="card edform" noValidate aria-label={`${index + 1}-savol`} onSubmit={event => event.preventDefault()}>
        <div className="row row--between">
          <h2 className="h2">{index + 1}-savol</h2>
          <div className="row">
            {saved && movable > 1 && (
              <>
                <IconButton icon="up" label="Savolni yuqoriga surish" disabled={index === 0} onClick={() => editor.move(key, index - 1)} />
                <IconButton icon="down" label="Savolni pastga surish" disabled={index >= movable - 1} onClick={() => editor.move(key, index + 1)} />
              </>
            )}
            <Button kind="link" icon="trash" onClick={onDelete}>Savolni o'chirish</Button>
          </div>
        </div>
        <Choice editor={editor} question={question} />
        {/* Tiklash yoki tashlab yuborish tanlanguncha maydonlar yopiq: aks holda ikki tahrir aralashib ketardi. */}
        <div className="edform__fields" inert={status === 'recovery'}>
          <Input id="savol-nomi" label="Savol nomi" autoComplete="off" value={fields.title} error={problems['title']}
            onChange={event => edit({ title: event.target.value })} />
          <TextArea id="shart" label="Shart" rows={3} value={fields.statement} error={problems['statement']}
            onChange={event => edit({ statement: event.target.value })} />
          <CodeField label="Boshlang'ich kod" hint="O'quvchi shu koddan boshlaydi." value={fields.starterCode} error={problems['starterCode']}
            onChange={starterCode => edit({ starterCode })} />
          <CodeField label="Namuna test" hint="O'quvchiga ko'rinadi, kodidan keyin ishga tushadi." value={fields.sampleCheck} error={problems['sampleCheck']}
            onChange={sampleCheck => edit({ sampleCheck })} />
          <TextArea id="kutilgan" label="Namuna testning kutilgan natijasi" className="mono" rows={1} spellCheck={false} value={fields.sampleOutput}
            error={problems['sampleOutput']} onChange={event => edit({ sampleOutput: event.target.value })} />
          <CodeField label="Yechim" hint="Savol tugagach proyektorda ko'rsatiladi." value={fields.solution} error={problems['solution']}
            onChange={solution => edit({ solution })} />
          <HiddenTests fields={fields} problems={problems} results={results} onChange={hiddenTests => edit({ hiddenTests })} />
        </div>
      </form>
      <aside className="edside">
        <CheckPanel question={question} occupied={occupied} onCheck={() => void editor.check(key)} />
        <div className="card field" inert={status === 'recovery'}>
          <label className="field__label" htmlFor="vaqt">Vaqt</label>
          <select className="input" id="vaqt" value={fields.timeLimitSeconds} onChange={event => edit({ timeLimitSeconds: Number(event.target.value) })}>
            {[...new Set([...TIMES, fields.timeLimitSeconds])].sort((a, b) => a - b).map(seconds => <option key={seconds} value={seconds}>{timeName(seconds)}</option>)}
          </select>
        </div>
        <div className="card card--yellow stack-s">
          <p className="strong">Ball qanday beriladi</p>
          <p className="small">To'g'ri javob: 500 dan 1000 gacha, tez yuborgan ko'proq oladi.</p>
          <p className="small">Qisman to'g'ri javob: 300 gacha.</p>
        </div>
      </aside>
    </>
  );
}

/** Yangi savolda bo'sh maydon hali xato emas: nima yetishmayotgani tepada yozilgan. */
function visibleProblems({ id, fields, refused }: Question): Problems {
  const problems = { ...problemsOf(fields), ...refused };
  if (id !== null) return problems;
  const required = ['title', 'statement', 'sampleCheck', 'sampleOutput'] as const;
  return Object.fromEntries(Object.entries(problems).filter(([field]) => !required.some(name => name === field && !fields[name].trim())));
}

/** Savol holati va o'qituvchidan kutilayotgan tanlov. */
function Choice({ editor, question }: { editor: QuizEditor; question: Question }) {
  const { key, status, fields, recovered, message } = question;
  switch (status) {
    case 'draft': {
      const missing = missingFields(fields);
      return (
        <Banner icon="pencil" tone="info" title="Qoralama: savol hali o'yinga qo'shilmagan">
          <p>{missing.length ? `To'ldiring: ${missing.join(', ')}. Shundan keyin savol o'zi saqlanadi.` : "Qizil bilan belgilangan maydonni to'g'rilang. Shundan keyin savol o'zi saqlanadi."} Hozircha u faqat shu brauzerda turadi.</p>
        </Banner>
      );
    }
    case 'invalid':
      return <Banner icon="alert" tone="bad" title="Oxirgi o'zgarish saqlanmadi"><p>Qizil bilan belgilangan maydonni to'g'rilang. Yozganingiz shu yerda turibdi.</p></Banner>;
    case 'failed':
      return <Banner icon="warn" tone="warn" title="Oxirgi o'zgarish saqlanmadi"><p>{message} Yozganingiz shu brauzerda turibdi va o'zi qayta yuboriladi.</p></Banner>;
    case 'conflict':
      return (
        <Banner icon="alert" tone="bad" title="Bu savol boshqa oynada o'zgartirilgan">
          <p>Qaysi nusxa qolishini tanlang. Quyida sizniki turibdi, u hali saqlanmagan.</p>
          <div className="row">
            <Button onClick={() => editor.takeTheirs(key)}>Boshqa oynadagisini ochish</Button>
            <Button onClick={() => editor.keepMine(key)}>Menikini saqlash</Button>
          </div>
        </Banner>
      );
    case 'gone':
      return (
        <Banner icon="alert" tone="bad" title="Bu savol boshqa oynada o'chirilgan">
          <p>Kerak bo'lsa, quyidagi matnni yangi savol qilib saqlang. Kerak bo'lmasa, savolni o'chiring.</p>
          <div className="row"><Button onClick={() => editor.addAgain(key)}>Yangi savol qilib saqlash</Button></div>
        </Banner>
      );
    case 'recovery':
      return (
        <Banner icon="info" tone="warn" title="Saqlanmay qolgan o'zgarish topildi">
          <p>Bu savolni {timeText(recovered?.at ?? '')} da tahrirlagansiz, lekin u serverga yetib bormagan. Quyida serverdagi nusxa turibdi.</p>
          <div className="row">
            <Button onClick={() => editor.restore(key)}>O'zgarishni tiklash</Button>
            <Button onClick={() => editor.discardRecovered(key)}>Tashlab yuborish</Button>
          </div>
        </Banner>
      );
    default:
      return null;
  }
}

function Banner({ icon, tone, title, children }: { icon: 'pencil' | 'alert' | 'warn' | 'info'; tone: 'info' | 'bad' | 'warn'; title: string; children: ReactNode }) {
  return (
    <div className={`notice notice--${tone} choice`} role={tone === 'info' ? 'status' : 'alert'}>
      <Icon name={icon} /><div className="stack-s"><p className="strong">{title}</p>{children}</div>
    </div>
  );
}
