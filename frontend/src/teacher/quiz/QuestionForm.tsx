import { useEffect, useRef, type ReactNode } from 'react';
import { timeText } from '../../lib/format';
import { Button, Input, TextArea } from '../../ui/controls';
import { Icon } from '../../ui/Icon';
import { ChoiceForm } from './ChoiceForm';
import { CodeField } from './CodeField';
import { isChoice, isMissing, isUntouched, missingFields, problemsOf, type Fields, type Problems } from './fields';
import { HiddenTests } from './HiddenTests';
import { isOutdated, type Question, type QuizEditor } from './store';

interface QuestionFormProps {
  editor: QuizEditor;
  question: Question;
  index: number;
}

/** O'rta ustun: bitta savolning o'zi. Savol almashsa `key` bilan qaytadan yasaladi. */
export function QuestionForm({ editor, question, index }: QuestionFormProps) {
  const { key, fields, status } = question;
  const edit = (change: Partial<Fields>) => editor.edit(key, change);
  const problems = visibleProblems(question);
  const choice = isChoice(fields.type);
  const blank = useRef(question.id === null && isUntouched(fields));
  useEffect(() => { if (blank.current) document.getElementById(choice ? 'savol' : 'savol-nomi')?.focus(); }, [choice]);
  return (
    <form className={`edform ${choice ? '' : 'card edform--kod'}`} noValidate aria-label={`${index + 1}-savol`} onSubmit={event => event.preventDefault()}>
      <Choice editor={editor} question={question} />
      {/* Tiklash yoki tashlab yuborish tanlanguncha maydonlar yopiq: aks holda ikki tahrir aralashib ketardi. */}
      <div className="edform__fields" inert={status === 'recovery'}>
        {choice ? <ChoiceForm fields={fields} problems={problems} onEdit={edit} /> : <CodeForm question={question} problems={problems} onEdit={edit} />}
      </div>
    </form>
  );
}

function CodeForm({ question, problems, onEdit }: { question: Question; problems: Problems; onEdit(change: Partial<Fields>): void }) {
  const { fields, check } = question;
  const results = check.state === 'done' && check.result.status === 'GRADED' && !isOutdated(question) ? check.result.tests : null;
  return (
    <>
      <Input id="savol-nomi" label="Savol nomi" autoComplete="off" value={fields.title} error={problems['title']}
        onChange={event => onEdit({ title: event.target.value })} />
      <TextArea id="shart" label="Shart" rows={3} value={fields.statement} error={problems['statement']}
        onChange={event => onEdit({ statement: event.target.value })} />
      <CodeField label="Boshlang'ich kod" hint="O'quvchi shu koddan boshlaydi." value={fields.starterCode} error={problems['starterCode']}
        onChange={starterCode => onEdit({ starterCode })} />
      <CodeField label="Namuna test" hint="O'quvchiga ko'rinadi, kodidan keyin ishga tushadi." value={fields.sampleCheck} error={problems['sampleCheck']}
        onChange={sampleCheck => onEdit({ sampleCheck })} />
      <TextArea id="kutilgan" label="Namuna testning kutilgan natijasi" className="mono" rows={1} spellCheck={false} value={fields.sampleOutput}
        error={problems['sampleOutput']} onChange={event => onEdit({ sampleOutput: event.target.value })} />
      <CodeField label="Yechim" hint="Savol tugagach proyektorda ko'rsatiladi." value={fields.solution} error={problems['solution']}
        onChange={solution => onEdit({ solution })} />
      <HiddenTests fields={fields} problems={problems} results={results} onChange={hiddenTests => onEdit({ hiddenTests })} />
    </>
  );
}

/** Bo'sh joy hali xato emas: nima yetishmayotgani tepada yozilgan. O'yindagi kod savolida esa maydonning o'zida ham ko'rinadi. */
function visibleProblems({ id, fields, refused }: Question): Problems {
  const problems = { ...problemsOf(fields), ...refused };
  if (id !== null && !isChoice(fields.type)) return problems;
  return Object.fromEntries(Object.entries(problems).filter(([field]) => !isMissing(field, fields)));
}

/** Savol holati va o'qituvchidan kutilayotgan tanlov. */
function Choice({ editor, question }: { editor: QuizEditor; question: Question }) {
  const { key, status, fields, recovered, message } = question;
  switch (status) {
    case 'draft':
    case 'invalid': {
      // Tegilmagan yangi savolda eslatma chiqmaydi: hali boshlanmagan.
      if (status === 'draft' && isUntouched(fields)) return null;
      const missing = missingFields(fields);
      const action = missing.length ? `To'ldiring: ${missing.join(', ')}.` : "Qizil bilan belgilangan joyni to'g'rilang.";
      return status === 'draft' ? <Banner icon="pencil" tone="info" title="Qoralama"><p>{action} Shundan keyin savol o'zi o'yinga qo'shiladi, hozircha shu brauzerda turadi.</p></Banner>
        : <Banner icon="alert" tone="bad" title="Oxirgi o'zgarish saqlanmadi"><p>{action} Yozganingiz shu yerda turibdi, o'yinda esa oldingi nusxasi qolgan.</p></Banner>;
    }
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
