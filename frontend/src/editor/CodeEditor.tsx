import { closeBrackets, closeBracketsKeymap, insertBracket } from '@codemirror/autocomplete';
import { defaultKeymap, history, historyKeymap, indentLess, indentMore } from '@codemirror/commands';
import { python } from '@codemirror/lang-python';
import { bracketMatching, HighlightStyle, indentUnit, syntaxHighlighting } from '@codemirror/language';
import { Compartment, EditorSelection, EditorState, RangeSet, StateEffect, StateField, type Extension } from '@codemirror/state';
import { Decoration, EditorView, gutterLineClass, GutterMarker, keymap, lineNumbers } from '@codemirror/view';
import { tags as t } from '@lezer/highlight';
import { useEffect, useId, useImperativeHandle, useRef, type Ref } from 'react';
import './editor.css';

export interface EditorHandle {
  /** Belgini klaviaturadan yozilgandek qo'yadi. */
  insert(text: string): void;
  /** Kursorni ko'rinadigan joyga suradi. */
  reveal(): void;
}

export interface CodeEditorProps {
  ref?: Ref<EditorHandle>;
  /** Boshlang'ich matn. Keyin muharrir o'zi yuritadi: boshqa savol uchun `key` bering. */
  initialCode: string;
  label: string;
  readOnly: boolean;
  /** Xato qatori. Har tekshiruvda yangi obyekt: qator o'zgarmasa ham belgi qaytadan qo'yiladi. */
  mark: { line?: number };
  onChange(code: string): void;
  onFocusChange(focused: boolean): void;
  /** Kompyuterda ochilishi bilan fokus oladi. Bir sahifada bir nechta muharrir bo'lsa o'chiriladi. */
  autoFocus?: boolean;
  /** Yopishqoq sarlavha va tugmalar kursorni yopib qo'ymasin: tepadan va pastdan band joy. */
  covered(): { top: number; bottom: number };
}

/** VS Code (qorong'i) ranglari, tokens.css dan. */
const highlight = HighlightStyle.define([
  { tag: [t.keyword, t.bool, t.null, t.self, t.operatorKeyword], color: 'var(--code-keyword)' },
  { tag: [t.string, t.special(t.string)], color: 'var(--code-string)' },
  { tag: t.number, color: 'var(--code-number)' },
  { tag: t.comment, color: 'var(--code-comment)' },
  { tag: [t.function(t.variableName), t.function(t.propertyName), t.function(t.definition(t.variableName))], color: 'var(--code-function)' },
  { tag: [t.className, t.definition(t.className)], color: 'var(--code-class)' },
]);

const setErrorLine = StateEffect.define<number>();
const badLine = Decoration.line({ class: 'is-bad' });
const badGutter = new class extends GutterMarker { override elementClass = 'is-bad'; }();

/** Xato qatori belgisi matn o'zgarganda o'z qatori bilan suriladi. */
const errorLineField = StateField.define<number | null>({
  create: () => null,
  update(position, transaction) {
    for (const effect of transaction.effects) {
      if (effect.is(setErrorLine)) {
        const line = effect.value;
        return line >= 1 && line <= transaction.state.doc.lines ? transaction.state.doc.line(line).from : null;
      }
    }
    return position === null ? null : transaction.state.doc.lineAt(transaction.changes.mapPos(position)).from;
  },
  provide: field => [
    EditorView.decorations.from(field, at => at === null ? Decoration.none : Decoration.set(badLine.range(at))),
    gutterLineClass.from(field, at => at === null ? RangeSet.empty : RangeSet.of(badGutter.range(at))),
  ],
});

function insertTab(view: EditorView): boolean {
  if (view.state.selection.ranges.some(range => !range.empty)) return indentMore(view);
  view.dispatch(view.state.changeByRange(range => {
    const column = range.head - view.state.doc.lineAt(range.head).from;
    const spaces = ' '.repeat(4 - column % 4);
    return { changes: { from: range.head, insert: spaces }, range: EditorSelection.cursor(range.head + spaces.length) };
  }), { scrollIntoView: true, userEvent: 'input' });
  return true;
}

const lock = (readOnly: boolean): Extension => [EditorState.readOnly.of(readOnly), EditorView.editable.of(!readOnly)];

export default function CodeEditor({ ref, initialCode, label, readOnly, mark, autoFocus = true, onChange, onFocusChange, covered }: CodeEditorProps) {
  const host = useRef<HTMLDivElement>(null);
  const view = useRef<EditorView | null>(null);
  const locked = useRef(new Compartment());
  const callbacks = useRef({ onChange, onFocusChange, covered });
  const hint = useId();
  const start = useRef({ initialCode, label, readOnly, autoFocus, hint });
  useEffect(() => { callbacks.current = { onChange, onFocusChange, covered }; });

  useEffect(() => {
    const { initialCode, label, readOnly, autoFocus, hint } = start.current;
    const editor = new EditorView({
      parent: host.current!,
      state: EditorState.create({
        doc: initialCode,
        selection: { anchor: initialCode.length },
        extensions: [
          lineNumbers(),
          history(),
          python(),
          indentUnit.of('    '),
          EditorState.tabSize.of(4),
          syntaxHighlighting(highlight),
          bracketMatching(),
          closeBrackets(),
          keymap.of([...closeBracketsKeymap, { key: 'Tab', run: insertTab, shift: indentLess }, ...defaultKeymap, ...historyKeymap]),
          errorLineField,
          locked.current.of(lock(readOnly)),
          EditorView.contentAttributes.of({
            'aria-label': label, 'aria-describedby': hint,
            autocapitalize: 'off', autocorrect: 'off', autocomplete: 'off', spellcheck: 'false',
          }),
          EditorView.scrollMargins.of(() => callbacks.current.covered()),
          EditorView.updateListener.of(update => {
            if (update.docChanged) callbacks.current.onChange(update.state.doc.toString());
            if (update.focusChanged) callbacks.current.onFocusChange(update.view.hasFocus);
          }),
        ],
      }),
    });
    view.current = editor;
    // Telefonda fokus klaviaturani ochib, savol matnini yopib qo'yadi.
    if (autoFocus && !readOnly && matchMedia('(hover: hover) and (pointer: fine)').matches) {
      editor.contentDOM.focus({ preventScroll: true });
    }
    return () => {
      editor.destroy();
      view.current = null;
    };
  }, []);

  useEffect(() => {
    view.current?.dispatch({ effects: locked.current.reconfigure(lock(readOnly)) });
  }, [readOnly]);

  useEffect(() => {
    view.current?.dispatch({ effects: setErrorLine.of(mark.line ?? 0) });
  }, [mark]);

  useImperativeHandle(ref, () => ({
    insert(text) {
      const editor = view.current;
      if (!editor || editor.state.readOnly) return;
      editor.dispatch(insertBracket(editor.state, text)
        ?? editor.state.update(editor.state.replaceSelection(text), { scrollIntoView: true, userEvent: 'input.type' }));
      editor.focus();
    },
    reveal() {
      view.current?.dispatch({ effects: EditorView.scrollIntoView(view.current.state.selection.main.head) });
    },
  }), []);

  return (
    <div className="editor editor--live" ref={host}>
      <p className="sr" id={hint}>Muharrirdan klaviatura bilan chiqish: Esc, keyin Tab.</p>
    </div>
  );
}
