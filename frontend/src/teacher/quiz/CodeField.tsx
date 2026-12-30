import { Suspense, useId } from 'react';
import { CodeEditor } from '../../editor/load';
import { CodeBlock } from '../../ui/Code';
import { FieldNote } from '../../ui/controls';

const NO_ERROR_LINE = {};
const nothing = () => undefined;
/** Yopishqoq yuqori panel kursorni yopib qo'ymasin. */
const covered = () => ({ top: 96, bottom: 24 });

/** Kod maydoni. Matnni muharrir o'zi yuritadi, tashqaridan almashsa komponentga yangi `key` beriladi. */
export function CodeField({ label, hint, error, value, onChange }:
  { label: string; hint?: string; error?: string | undefined; value: string; onChange(code: string): void }) {
  const note = useId();
  return (
    <div className="field" role="group" aria-label={label} aria-describedby={error || hint ? note : undefined} data-invalid={error ? true : undefined}>
      <span className="field__label" aria-hidden="true">{label}</span>
      <Suspense fallback={<CodeBlock code={value} label={label} />}>
        <CodeEditor initialCode={value} label={label} readOnly={false} mark={NO_ERROR_LINE} autoFocus={false}
          onChange={onChange} onFocusChange={nothing} covered={covered} />
      </Suspense>
      <FieldNote id={note} hint={hint} error={error} />
    </div>
  );
}
