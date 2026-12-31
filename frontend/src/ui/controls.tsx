import { useState, type ButtonHTMLAttributes, type InputHTMLAttributes, type ReactNode, type TextareaHTMLAttributes } from 'react';
import { Icon, Spinner, type IconName } from './Icon';
import { useOnline } from './surface';

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  children: ReactNode;
  kind?: 'primary' | 'secondary' | 'danger' | 'link';
  icon?: IconName;
  iconEnd?: IconName;
  /** Ish ketmoqda: aylanma belgi, bosish ta'sir qilmaydi, lekin fokus joyida qoladi. */
  busy?: boolean;
  /** Yonidagi amal tugashini kutmoqda: bosish ta'sir qilmaydi, fokus joyida. Cho'zilsagina so'nadi, tez javobda lipillamaydi. */
  waiting?: boolean;
  /** Internet kerak: uzilganda o'chadi. */
  network?: boolean;
  big?: boolean;
  block?: boolean;
  /** Faqat belgi ko'rinadi, matn ekran o'qigichga va sichqoncha ustida chiqadi */
  compact?: boolean;
}

export function Button({ children, kind = 'secondary', icon, iconEnd, busy = false, waiting = false, network = false, big = false,
  block = false, compact = false, className = '', type = 'button', disabled = false, onClick, ...rest }: ButtonProps) {
  const online = useOnline();
  const look = kind === 'link' ? 'link'
    : `btn btn--${kind}${big ? ' btn--big' : ''}${block ? ' btn--block' : ''}${compact ? ' btn--icon' : ''}`;
  return (
    <button
      {...rest}
      type={type}
      className={`${look} ${className}`}
      disabled={disabled || (network && !online)}
      aria-disabled={busy || waiting || undefined}
      aria-busy={busy || undefined}
      title={compact && typeof children === 'string' ? children : undefined}
      onClick={event => {
        if (busy || waiting) event.preventDefault();
        else onClick?.(event);
      }}
    >
      {busy ? <Spinner /> : icon && <Icon name={icon} />}
      <span className={compact ? 'sr' : undefined}>{children}</span>
      {iconEnd && !busy && <Icon name={iconEnd} />}
    </button>
  );
}

/** Matnsiz tugma: vazifasi ekran o'qigichga va sichqoncha ustida ko'rinadi. */
export function IconButton({ icon, label, network = false, disabled = false, className = '', ...rest }:
  ButtonHTMLAttributes<HTMLButtonElement> & { icon: IconName; label: string; network?: boolean }) {
  const online = useOnline();
  return (
    <button {...rest} type="button" className={`iconbtn ${className}`} aria-label={label} title={label} disabled={disabled || (network && !online)}>
      <Icon name={icon} />
    </button>
  );
}

/** Maydon ostidagi izoh yoki xato. Xato bo'lsa izoh o'rnida chiqadi. */
export function FieldNote({ id, hint, error }: { id: string; hint?: string | undefined; error?: string | undefined }) {
  if (error) return <p className="field__error" id={id} role="alert"><Icon name="alert" /><span>{error}</span></p>;
  return hint ? <p className="field__hint" id={id}>{hint}</p> : null;
}

interface TextAreaProps extends TextareaHTMLAttributes<HTMLTextAreaElement> {
  id: string;
  label: string;
  hint?: string;
  error?: string | undefined;
}

export function TextArea({ id, label, hint, error, className = '', ...rest }: TextAreaProps) {
  const note = `${id}-izoh`;
  return (
    <div className="field">
      <label className="field__label" htmlFor={id}>{label}</label>
      <textarea {...rest} className={`input ${className}`} id={id} aria-invalid={error ? true : undefined} aria-describedby={error || hint ? note : undefined} />
      <FieldNote id={note} hint={hint} error={error} />
    </div>
  );
}

interface InputProps extends InputHTMLAttributes<HTMLInputElement> {
  id: string;
  label: string;
  hideLabel?: boolean;
  hint?: string;
  error?: string | undefined;
  icon?: IconName;
}

export function Input({ id, label, hideLabel = false, hint, error, icon, className = '', type = 'text', ...rest }: InputProps) {
  const [shown, setShown] = useState(false);
  const password = type === 'password';
  const note = error ? `${id}-xato` : hint ? `${id}-izoh` : undefined;
  return (
    <div className="field">
      <label className={`field__label ${hideLabel ? 'sr' : ''}`} htmlFor={id}>{label}</label>
      <div className={`field__box ${password ? 'field__box--btn' : ''}`}>
        {icon && <span className="field__icon"><Icon name={icon} /></span>}
        <input
          aria-invalid={error ? true : undefined}
          {...rest}
          className={`input ${icon ? 'input--icon' : ''} ${className}`}
          id={id}
          type={password && shown ? 'text' : type}
          aria-describedby={note}
        />
        {password && (
          <button type="button" className="field__btn" aria-label={shown ? 'Parolni yashirish' : "Parolni ko'rsatish"}
            onClick={() => setShown(!shown)}>
            <Icon name={shown ? 'eyeoff' : 'eye'} />
          </button>
        )}
      </div>
      {note && <FieldNote id={note} hint={hint} error={error} />}
    </div>
  );
}
