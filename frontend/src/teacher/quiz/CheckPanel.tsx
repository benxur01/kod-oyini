import type { CheckedTest, CheckResult } from '../../api/types';
import { Output } from '../../ui/Code';
import { Button } from '../../ui/controls';
import { Badge, Notice } from '../../ui/display';
import { Spinner } from '../../ui/Icon';
import { writtenTests } from './fields';
import { isOutdated, type Question } from './store';

export const TestBadge = ({ test }: { test: CheckedTest }) =>
  test.passed ? <Badge tone="ok" icon="check">O'tdi</Badge> : <Badge tone="bad" icon="x">O'tmadi</Badge>;

const REASONS: Record<CheckedTest['reason'], string> = {
  OK: '',
  DIFFERENT: 'Natija kutilganidan farq qiladi.',
  ERROR: "Kod xato bilan to'xtadi.",
  TIMEOUT: "Kod 3 soniyada tugamadi. Cheksiz sikl yo'qmi?",
  OUTPUT: "Kod juda ko'p matn chiqardi (64 KB dan oshdi).",
  NOT_RUN: "Bu testga vaqt yetmadi: hamma testga jami 20 soniya beriladi.",
};

interface CheckPanelProps {
  question: Question;
  /** Boshqa savol tekshirilyapti: bir vaqtda bittasi mumkin. */
  occupied: boolean;
  onCheck(): void;
}

/** Yechimni haqiqiy tekshiruvchida sinash va har testning natijasi. */
export function CheckPanel({ question, occupied, onCheck }: CheckPanelProps) {
  const { check, fields, status } = question;
  const running = check.state === 'running';
  const empty = !fields.solution.trim();
  const blocked = status === 'draft' || status === 'recovery' || status === 'conflict' || status === 'gone';
  const total = 1 + writtenTests(fields).length;
  const result = check.state === 'done' ? check.result : null;
  const outdated = isOutdated(question);
  return (
    <section className="card stack" aria-label="Yechimni tekshirish">
      {running ? <div className="notice notice--info" role="status"><Spinner /><span>{total} ta test ishlamoqda</span></div>
        : check.state === 'failed' ? <Notice tone="warn">{check.message}</Notice>
          : result && <Summary result={result} outdated={outdated} />}
      <Button kind="primary" block network busy={running} disabled={empty || blocked || (occupied && !running)} onClick={onCheck}>
        {running ? 'Tekshirilmoqda' : 'Yechimni tekshirish'}
      </Button>
      <p className="small muted">
        {empty ? 'Avval yechimni yozing.' : blocked ? "Savol o'yinga qo'shilgach tekshirsa bo'ladi." : occupied && !running ? 'Boshqa savol tekshirilmoqda, tugashini kuting.'
          : "Yechim namuna va yashirin testlarning hammasidan o'tishi kerak."}
      </p>
      {result && result.tests.length > 0 && (
        <ol className={`checked ${outdated ? 'is-outdated' : ''}`}>{result.tests.map(test => <Checked key={test.index} test={test} />)}</ol>
      )}
    </section>
  );
}

function Summary({ result: { status, passed, total }, outdated }: { result: CheckResult; outdated: boolean }) {
  if (status === 'UNAVAILABLE') {
    return <Notice tone="warn">Tekshiruvchi javob bermadi. Savol saqlangan, birozdan keyin qayta urining.</Notice>;
  }
  if (outdated) return <Notice tone="warn">Natija eskirgan: savol keyin o'zgargan. Qayta tekshiring.</Notice>;
  return passed === total ? <Notice tone="ok">Yechim hamma testdan o'tdi: {passed} / {total}</Notice>
    : <Notice tone="bad">Yechim {total} testdan {passed} tasidan o'tdi</Notice>;
}

function Checked({ test }: { test: CheckedTest }) {
  const name = test.kind === 'SAMPLE' ? 'Namuna test' : `${test.index}-test`;
  return (
    <li className="checked__test">
      <div className="row row--between"><h3 className="strong small">{name}</h3><TestBadge test={test} /></div>
      {!test.passed && (
        <>
          <p className="small">{REASONS[test.reason]}</p>
          {test.reason === 'DIFFERENT' && <><p className="small strong">Kutilgan</p><Output label={`${name}: kutilgan natija`}>{test.expected || ' '}</Output></>}
          {(test.actual || test.reason === 'DIFFERENT') && (
            <><p className="small strong">{test.reason === 'ERROR' ? 'Xato' : 'Chiqdi'}</p><Output label={`${name}: chiqqan natija`}>{test.actual || "(bo'sh)"}</Output></>
          )}
        </>
      )}
    </li>
  );
}
