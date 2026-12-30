import { Fragment, type ReactNode } from 'react';
import { Icon } from './Icon';

/** Faqat o'qiladigan kod. Muharrir (CodeMirror) bu yerda ishlatilmaydi: proyektor uni yuklamaydi. */

const KEYWORD = /^(class|def|if|elif|else|return|pass|for|while|in|not|and|or|is|import|from|as|with|try|except|finally|raise|True|False|None|lambda|yield|break|continue|global|del|assert)$/;
const TOKEN = /(#.*)|("[^"]*"?|'[^']*'?)|(@?[A-Za-z_]\w*)|(\b\d+(?:\.\d+)?)/g;

function wordClass(word: string, rest: string): string | null {
  if (KEYWORD.test(word)) return 't-k';
  if (/^[A-Z]/.test(word)) return 't-t';
  return /^\s*\(/.test(rest) ? 't-f' : null;
}

function highlight(line: string): ReactNode[] {
  const parts: ReactNode[] = [];
  let end = 0;
  for (const match of line.matchAll(TOKEN)) {
    const [text, comment, string, word] = match;
    const next = match.index + text.length;
    const className = comment ? 't-c' : string ? 't-s' : word ? wordClass(word, line.slice(next)) : 't-n';
    parts.push(line.slice(end, match.index));
    parts.push(className ? <span className={className}>{text}</span> : text);
    end = next;
  }
  parts.push(line.slice(end));
  return parts.map((part, i) => <Fragment key={i}>{part}</Fragment>);
}

export function CodeBlock({ code, label, name }: { code: string; label: string; name?: string }) {
  const lines = code.split('\n');
  return (
    <div className="editor" role="group" aria-label={label}>
      {name && <p className="editor__name"><Icon name="code" />{name}</p>}
      <div className="editor__body">
        <div className="editor__gutter" aria-hidden="true">{lines.map((_, i) => <span key={i}>{i + 1}</span>)}</div>
        {/* Uzun qatorni klaviatura bilan ham surish mumkin */}
        {/* oxlint-disable-next-line jsx-a11y/no-noninteractive-tabindex */}
        <div className="editor__scroll" tabIndex={0} role="region" aria-label={label}>
          <div className="editor__grid"><pre>{lines.map((line, i) => <span key={i} className="ln">{line ? highlight(line) : '\u200b'}</span>)}</pre></div>
        </div>
      </div>
    </div>
  );
}

export function Output({ children, label }: { children: string; label: string }) {
  return <pre className="output" role="region" aria-label={label}>{children}</pre>;
}
