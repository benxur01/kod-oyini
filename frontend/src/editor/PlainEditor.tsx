import { useImperativeHandle, useRef } from 'react';
import type { CodeEditorProps } from './CodeEditor';

/** CodeMirror yuklanmasa (internet uzilgan payt) o'quvchi baribir yoza oladi. */
export default function PlainEditor({ ref, initialCode, label, readOnly, onChange, onFocusChange }: CodeEditorProps) {
  const area = useRef<HTMLTextAreaElement>(null);
  useImperativeHandle(ref, () => ({
    insert(text) {
      const element = area.current;
      if (!element || element.readOnly) return;
      element.focus();
      element.setRangeText(text, element.selectionStart, element.selectionEnd, 'end');
      onChange(element.value);
    },
    reveal() {
      area.current?.scrollIntoView({ block: 'nearest' });
    },
  }), [onChange]);
  return (
    <div className="editor">
      <textarea ref={area} className="editor__plain" aria-label={label} defaultValue={initialCode} readOnly={readOnly} rows={8}
        spellCheck={false} autoCapitalize="off" autoComplete="off" autoCorrect="off"
        onChange={event => onChange(event.target.value)} onFocus={() => onFocusChange(true)} onBlur={() => onFocusChange(false)} />
    </div>
  );
}
