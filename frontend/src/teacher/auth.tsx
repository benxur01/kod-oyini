import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { Navigate, useLocation, useNavigate } from 'react-router';
import { ApiError, messageOf } from '../api/http';
import { session, useTeacher } from '../api/session';
import { returnTo } from '../site/returnTo';
import { Topbar } from '../site/Topbar';
import { Button, Input } from '../ui/controls';
import { CodeSticker, Notice, Page } from '../ui/display';
import { useSurface } from '../ui/surface';
import { requestReset, resetPassword } from './api';

const MIN_PASSWORD = 10;
const MAX_EMAIL = 254;
const bytes = (text: string) => new TextEncoder().encode(text).length;
const passwordProblem = (password: string) =>
  bytes(password) < MIN_PASSWORD ? 'Kamida 10 ta belgi kerak' : bytes(password) > 72 ? "Ko'pi bilan 72 ta belgi bo'lsin" : '';

interface FormProps {
  title: string;
  text: string;
  children: ReactNode;
  onSubmit(): void;
}

function AuthPage({ title, text, children, onSubmit }: FormProps) {
  useSurface('ish', 'calm');
  return (
    <Page><Topbar /><main className="auth">
      <section className="auth__side" aria-label="Kod o'yini haqida">
        <p className="auth__title display">Dars o'yinga aylanadi, kod esa haqiqiy</p>
        <div className="auth__art" aria-hidden="true">
          <div className="ticket ticket--tilt auth__ticket"><p className="pin__label">O'yin PIN kodi</p><p className="pin__code">482 913</p></div>
          <CodeSticker className="auth__s1 sticker--yellow">def</CodeSticker><CodeSticker className="auth__s2 sticker--sky">print()</CodeSticker>
          <CodeSticker className="auth__s3">self</CodeSticker><CodeSticker className="auth__s4 sticker--coral">True</CodeSticker>
        </div>
        <p className="auth__text strong">O'quvchilar PIN bilan kiradi, Python yozadi va natijani darhol ko'radi.</p>
      </section>
      <section className="auth__main">
        <form className="auth__form card" noValidate onSubmit={(event: FormEvent) => { event.preventDefault(); onSubmit(); }}>
          <div className="stack-s"><h1 className="h1">{title}</h1><p className="muted">{text}</p></div>
          {children}
        </form>
      </section>
    </main></Page>
  );
}

/** Forma yuborilishi: ikki marta bosilsa ham bitta so'rov, xato shu yerda turadi. */
function useSubmit(work: () => Promise<void>) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const pending = useRef(false);
  const submit = () => {
    if (pending.current) return;
    pending.current = true;
    setBusy(true);
    setError(null);
    work().catch(setError).finally(() => {
      pending.current = false;
      setBusy(false);
    });
  };
  const fields = error instanceof ApiError ? error.fields : {};
  /** Maydonga tegishli xato o'sha maydon tagida chiqadi, qolgani tepada. */
  const general = error !== null && !Object.keys(fields).length ? messageOf(error) : '';
  return { busy, submit, fields, general, clear: () => setError(null) };
}

const target = (state: unknown) => returnTo(state)?.from ?? '/oqituvchi';

/** Kirish, ro'yxatdan o'tish va parolni tiklash orasida yurish: kirgach baribir so'ralgan sahifa ochiladi. */
function useSwitch() {
  const navigate = useNavigate();
  const { state } = useLocation();
  return (path: string) => void navigate(path, { state: returnTo(state) });
}

export function LoginPage() {
  const teacher = useTeacher();
  const switchTo = useSwitch();
  const location = useLocation();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const { busy, submit, general, clear } = useSubmit(() => session.login(email.trim(), password));

  // Avval kirilgan bo'lsa parol qayta so'ralmaydi. Tiklab bo'lmasa forma shundoq turadi.
  useEffect(() => { session.restore().catch(() => undefined); }, []);
  if (teacher) return <Navigate to={target(location.state)} replace />;

  const saved = (location.state as { saved?: boolean } | null)?.saved;
  const invalid = general ? true : undefined;
  return (
    <AuthPage title="Xush kelibsiz" text="O'qituvchi hisobiga kiring." onSubmit={submit}>
      {general ? <Notice tone="bad">{general}</Notice> : saved && <Notice tone="ok">Parol saqlandi. Yangi parol bilan kiring.</Notice>}
      <Input id="email" label="Email" type="email" autoComplete="email" maxLength={MAX_EMAIL} placeholder="ism@maktab.uz" value={email} aria-invalid={invalid}
        onChange={event => { setEmail(event.target.value); clear(); }} />
      <Input id="parol" label="Parol" type="password" autoComplete="current-password" value={password} aria-invalid={invalid}
        onChange={event => { setPassword(event.target.value); clear(); }} />
      <Button type="submit" kind="primary" block network busy={busy} disabled={!email.trim() || !password}>{busy ? 'Kirilmoqda' : 'Kirish'}</Button>
      <div className="row row--between">
        <Button kind="link" onClick={() => switchTo('/oqituvchi/parol')}>Parolni unutdim</Button>
        <Button kind="link" onClick={() => switchTo('/oqituvchi/royxat')}>Ro'yxatdan o'tish</Button>
      </div>
    </AuthPage>
  );
}

export function RegisterPage() {
  const teacher = useTeacher();
  const switchTo = useSwitch();
  const location = useLocation();
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [checked, setChecked] = useState(false);
  const { busy, submit, fields, general } = useSubmit(() => session.register(name.trim(), email.trim(), password));
  if (teacher) return <Navigate to={target(location.state)} replace />;

  const problem = passwordProblem(password);
  return (
    <AuthPage title="Ro'yxatdan o'tish" text="O'qituvchi uchun hisob oching." onSubmit={() => { setChecked(true); if (!problem) submit(); }}>
      {general && <Notice tone="bad">{general}</Notice>}
      <Input id="ism" label="Ism va familiya" autoComplete="name" maxLength={80} value={name} error={fields['name']} onChange={event => setName(event.target.value)} />
      <Input id="email" label="Email" type="email" autoComplete="email" maxLength={MAX_EMAIL} placeholder="ism@maktab.uz" value={email} error={fields['email']}
        onChange={event => setEmail(event.target.value)} />
      <Input id="parol" label="Parol" type="password" autoComplete="new-password" hint="Kamida 10 ta belgi" value={password}
        error={(checked && problem) || fields['password']} onChange={event => setPassword(event.target.value)} />
      <Button type="submit" kind="primary" block network busy={busy} disabled={!name.trim() || !email.trim() || !password}>Hisob ochish</Button>
      <div className="row row--center"><Button kind="link" onClick={() => switchTo('/oqituvchi/kirish')}>Hisobim bor, kirish</Button></div>
    </AuthPage>
  );
}

export function ForgotPage() {
  const switchTo = useSwitch();
  const [email, setEmail] = useState('');
  const [sent, setSent] = useState(false);
  const { busy, submit, general } = useSubmit(async () => {
    await requestReset(email.trim());
    setSent(true);
  });
  return (
    <AuthPage title="Parolni tiklash" text="Emailingizga havola yuboramiz. Havola 30 daqiqa ishlaydi." onSubmit={submit}>
      {general && <Notice tone="bad">{general}</Notice>}
      {/* Server email ro'yxatda bor-yo'qligini aytmaydi, biz ham aytmaymiz */}
      {sent && <Notice tone="ok">Bu email ro'yxatdan o'tgan bo'lsa, havola yuborildi. Pochtangizni tekshiring.</Notice>}
      <Input id="email" label="Email" type="email" autoComplete="email" maxLength={MAX_EMAIL} placeholder="ism@maktab.uz" value={email}
        onChange={event => { setEmail(event.target.value); setSent(false); }} />
      <Button type="submit" kind="primary" icon="send" block network busy={busy} disabled={!email.trim() || sent}>Havolani yuborish</Button>
      <div className="row row--center"><Button kind="link" icon="left" onClick={() => switchTo('/oqituvchi/kirish')}>Kirishga qaytish</Button></div>
    </AuthPage>
  );
}

/** Xatdagi havola: /parol-tiklash#token=... Token # dan keyin turadi, serverga va jurnalga tushmaydi. */
export function ResetPage() {
  const navigate = useNavigate();
  const token = new URLSearchParams(useLocation().hash.slice(1)).get('token') ?? '';
  const [password, setPassword] = useState('');
  const [repeat, setRepeat] = useState('');
  const [checked, setChecked] = useState(false);
  const { busy, submit, fields, general } = useSubmit(async () => {
    await resetPassword(token, password);
    await navigate('/oqituvchi/kirish', { replace: true, state: { saved: true } });
  });
  const problem = passwordProblem(password);
  const different = password !== repeat;
  return (
    <AuthPage title="Yangi parol" text="Yangi parolni ikki marta yozing." onSubmit={() => { setChecked(true); if (!problem && !different) submit(); }}>
      {(general || !token) && <Notice tone="bad">{general || "Tiklash havolasi to'liq emas. Xatdagi havolani qaytadan oching."}</Notice>}
      <Input id="parol1" label="Yangi parol" type="password" hint="Kamida 10 ta belgi" autoComplete="new-password" value={password}
        error={(checked && problem) || fields['password']} onChange={event => setPassword(event.target.value)} />
      <Input id="parol2" label="Parolni takrorlang" type="password" autoComplete="new-password" value={repeat}
        error={checked && !problem && different ? 'Parollar bir xil emas' : ''} onChange={event => setRepeat(event.target.value)} />
      <Button type="submit" kind="primary" block network busy={busy} disabled={!token || !password || !repeat}>Parolni saqlash</Button>
      <div className="row row--center"><Button kind="link" onClick={() => void navigate('/oqituvchi/parol')}>Yangi havola so'rash</Button></div>
    </AuthPage>
  );
}
