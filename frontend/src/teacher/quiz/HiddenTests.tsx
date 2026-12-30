import { useState } from 'react';
import type { CheckedTest } from '../../api/types';
import { Button, FieldNote, TextArea } from '../../ui/controls';
import { Badge, Notice } from '../../ui/display';
import { Modal } from '../../ui/Modal';
import { TestBadge } from './CheckPanel';
import { CodeField } from './CodeField';
import { MAX_TESTS, newTest, testField, writtenTests, type Fields, type HiddenTest, type Problems } from './fields';

/** @param results oxirgi tekshiruv natijasi, eskirgan bo'lsa null */
export function HiddenTests({ fields, problems, results, onChange }:
  { fields: Fields; problems: Problems; results: CheckedTest[] | null; onChange(tests: HiddenTest[]): void }) {
  const tests = fields.hiddenTests;
  const [open, setOpen] = useState<string | null>(null);
  const [deleting, setDeleting] = useState<HiddenTest | null>(null);
  const written = writtenTests(fields);

  const change = (uid: string, part: Partial<HiddenTest>) => onChange(tests.map(test => test.uid === uid ? { ...test, ...part } : test));
  const remove = ({ uid }: HiddenTest) => {
    setDeleting(null);
    onChange(tests.filter(test => test.uid !== uid));
  };
  const add = () => {
    const test = newTest();
    onChange([...tests, test]);
    setOpen(test.uid);
  };

  return (
    <section className="stack-s" aria-labelledby="yashirin-testlar">
      <div className="row"><h3 className="field__label" id="yashirin-testlar">Yashirin testlar</h3><Badge icon="eyeoff">o'quvchiga ko'rinmaydi</Badge></div>
      {!written.length && (
        <Notice tone="warn">Yashirin test yo'q. Namunaning javobini shunchaki print qilgan o'quvchi ham to'liq ball oladi. Kamida bitta test qo'shing.</Notice>
      )}
      <ol className="hidtests">
        {tests.map((test, i) => {
          const name = `${i + 1}-test`;
          const result = results?.[written.indexOf(test) + 1];
          const error = { check: problems[testField(test.uid, 'check')], output: problems[testField(test.uid, 'output')] };
          const actions = <Button kind="link" icon="trash" aria-label={`${name}ni o'chirish`}
            onClick={() => written.includes(test) ? setDeleting(test) : remove(test)}>O'chirish</Button>;
          return (
            <li key={test.uid} className="hidtest">
              <div className="row row--between"><h4 className="strong">{name}</h4>{result && written.includes(test) && <TestBadge test={result} />}</div>
              {test.uid === open ? (
                <>
                  <CodeField label={`${name}: tekshiruv kodi`} hint="O'quvchi kodidan keyin ishga tushadi." value={test.check} error={error.check}
                    onChange={check => change(test.uid, { check })} />
                  <TextArea id={`natija-${test.uid}`} label={`${name}: kutilgan natija`} className="mono" rows={1} spellCheck={false}
                    value={test.output} error={error.output} onChange={event => change(test.uid, { output: event.target.value })} />
                  <div className="row"><Button icon="check" onClick={() => setOpen(null)}>Tayyor</Button>{actions}</div>
                </>
              ) : (
                <>
                  {test.check.trim() ? <pre className="mono">{test.check}</pre> : <p className="muted small">Hali yozilmagan</p>}
                  {test.output && <p className="small">Kutilgan: <code className="hidtest__output">{test.output}</code></p>}
                  <FieldNote id={`xato-${test.uid}`} error={error.check ?? error.output} />
                  <div className="row"><Button kind="link" icon="pencil" aria-label={`${name}ni tahrirlash`} onClick={() => setOpen(test.uid)}>Tahrirlash</Button>{actions}</div>
                </>
              )}
            </li>
          );
        })}
      </ol>
      <div><Button icon="plus" disabled={tests.length >= MAX_TESTS} onClick={add}>Test qo'shish</Button></div>
      {tests.length >= MAX_TESTS && <p className="muted small">Savolda ko'pi bilan {MAX_TESTS} ta yashirin test bo'ladi.</p>}
      {deleting && (
        <Modal title="Test o'chirilsinmi?" text="Kodi va kutilgan natijasi o'chadi. Buni qaytarib bo'lmaydi." onClose={() => setDeleting(null)}>
          <div className="modal__acts">
            <Button kind="danger" onClick={() => remove(deleting)}>O'chirish</Button><Button onClick={() => setDeleting(null)}>Qoldirish</Button>
          </div>
        </Modal>
      )}
    </section>
  );
}
