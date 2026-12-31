import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Navigate, useNavigate, useSearchParams } from 'react-router';
import { ApiError, hasCode, messageOf } from '../api/http';
import { clockText, pinDigits, pinText } from '../lib/format';
import { storage } from '../lib/storage';
import { Button, Input } from '../ui/controls';
import { EmptyState, Notice, Sticker } from '../ui/display';
import { OnlineContext } from '../ui/surface';
import { useBrowserOnline } from '../ui/useBrowserOnline';
import { checkPin, join } from './api';
import { randomNickname } from './nicknames';
import { Decoration, Solo } from './Solo';
import { loadPlayer, savePlayer } from './storage';

/** PIN, keyin taxallus. PIN yozilgan zahoti tekshiriladi; QR havolasida esa taxallus bilan birga. */
export function JoinPage() {
  const [params] = useSearchParams();
  const linked = pinDigits(params.get('pin') ?? '');
  const linkedCode = params.get('kod') ?? '';
  const online = useBrowserOnline();
  const navigate = useNavigate();
  const [saved] = useState(() => loadPlayer(storage));
  const [pin, setPin] = useState(linked);
  const [step, setStep] = useState<'pin' | 'name'>(linked.length === 6 ? 'name' : 'pin');
  const [pinError, setPinError] = useState('');
  const [blockedUntil, setBlockedUntil] = useState(0);
  /** PIN to'g'ri, lekin hozir kirib bo'lmaydi: taxallus sahifasida ko'rinadi, u yerdan qayta urinsa bo'ladi. */
  const [closed, setClosed] = useState<unknown>(null);
  /** Taxallusni sayt beradi: PIN tekshirilganda server aytadi, QR da havolaning o'zida yozilgan. */
  const [given, setGiven] = useState(params.get('ism') === 'sayt');

  // QR qayta skaner qilinsa yoki sahifa yangilansa, o'sha o'yindagi o'quvchi o'z joyiga qaytadi.
  if (saved && linked === saved.pin) return <Navigate to="/oyin" replace />;

  /** QR dagi kod faqat o'sha PIN ga tegishli: o'quvchi boshqasini yozgan bo'lsa yuborilmaydi. */
  const code = pin === linked ? linkedCode : '';

  /** PIN ga tegishli xato PIN sahifasida ko'rinadi. @return xato shunday edimi */
  const showOnPinStep = (error: unknown): boolean => {
    if (hasCode(error, 'PIN_NOT_FOUND')) setPinError(messageOf(error));
    else if (hasCode(error, 'RATE_LIMITED')) setBlockedUntil(Date.now() + ((error as ApiError).retryAfter || 60) * 1000);
    else return false;
    setStep('pin');
    return true;
  };

  const next = async () => {
    try {
      const info = await checkPin(pin, code);
      setGiven(info?.giveNicknames === true);
      setClosed(null);
    } catch (error) {
      if (showOnPinStep(error)) return;
      if (!hasCode(error, 'GAME_LOCKED', 'GAME_FULL', 'GAME_OVER')) return setPinError(messageOf(error));
      setGiven(false);
      setClosed(error);
    }
    setStep('name');
  };

  const enter = async (nickname: string | null) => {
    try {
      const player = await join(pin, code, nickname);
      savePlayer(storage, { ...player, pin });
      await navigate('/oyin');
      return null;
    } catch (error) {
      // Havola olingandan keyin sozlama o'chirilgan: endi taxallusni o'quvchi yozadi.
      if (nickname === null && hasCode(error, 'VALIDATION')) {
        setGiven(false);
        return null;
      }
      return showOnPinStep(error) ? null : error;
    }
  };

  return (
    <OnlineContext value={online}>
      {step === 'pin'
        ? <PinStep pin={pin} error={pinError} blockedUntil={blockedUntil} canReturn={saved !== null}
          onReturn={() => void navigate('/oyin')} onChange={value => { setPin(value); setPinError(''); }} onNext={next} />
        : <NameStep pin={pin} given={given} closed={closed} onSubmit={enter} onReset={() => { setPin(''); setStep('pin'); }} />}
    </OnlineContext>
  );
}

function useSecondsLeft(until: number): number {
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    if (until <= Date.now()) return;
    const timer = setInterval(() => {
      setNow(Date.now());
      if (Date.now() >= until) clearInterval(timer);
    }, 250);
    return () => clearInterval(timer);
  }, [until]);
  return Math.max(0, Math.ceil((until - now) / 1000));
}

interface PinStepProps {
  pin: string;
  error: string;
  blockedUntil: number;
  canReturn: boolean;
  onReturn(): void;
  onChange(pin: string): void;
  onNext(): Promise<void>;
}

function PinStep({ pin, error, blockedUntil, canReturn, onReturn, onChange, onNext }: PinStepProps) {
  const wait = useSecondsLeft(blockedUntil);
  const [busy, setBusy] = useState(false);
  const pending = useRef(false);
  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (pending.current || pin.length < 6 || wait) return;
    pending.current = true;
    setBusy(true);
    await onNext();
    pending.current = false;
    setBusy(false);
  };
  return (
    <Solo background="lime" menu>
      <Decoration />
      <form className="card solo__card" noValidate onSubmit={submit}>
        <h1 className="h1">O'yinga kirish</h1>
        {wait > 0 && <Notice tone="warn">Juda ko'p urinish bo'ldi. Biroz kutib, qayta yozing.</Notice>}
        <Input id="pin" label="PIN kod" hint="Kod proyektorda yozilgan, 6 ta raqam" error={error} className="input--pin"
          inputMode="numeric" autoComplete="off" maxLength={7} placeholder="000 000" readOnly={busy || wait > 0}
          value={pinText(pin)} onChange={event => onChange(pinDigits(event.target.value))} />
        <Button type="submit" kind="primary" block big network busy={busy} disabled={pin.length < 6 || wait > 0} iconEnd={wait ? undefined : 'right'}>
          {wait ? `${clockText(wait * 1000)} dan keyin` : busy ? 'Tekshirilmoqda' : 'Davom etish'}
        </Button>
        {canReturn && <div className="row row--center"><Button kind="link" onClick={onReturn}>Oldingi o'yinga qaytish</Button></div>}
      </form>
    </Solo>
  );
}

function NameStep({ pin, given, closed, onSubmit, onReset }:
  { pin: string; /** Taxallusni sayt beradi */ given: boolean; closed: unknown; onSubmit(nickname: string | null): Promise<unknown>; onReset(): void }) {
  const [name, setName] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(closed);
  const pending = useRef(false);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (pending.current || (!given && !name.trim())) return;
    pending.current = true;
    setBusy(true);
    setError(null);
    setError(await onSubmit(given ? null : name.trim()));
    pending.current = false;
    setBusy(false);
  };

  if (hasCode(error, 'GAME_OVER')) {
    return (
      <Solo background="lime">
        <div className="card solo__card">
          <EmptyState icon="lock" title="O'yin yopildi" text="Bu o'yin tugagan. O'qituvchidan yangi PIN so'rang.">
            <Button kind="primary" block onClick={onReset}>Yangi PIN yozish</Button>
          </EmptyState>
        </div>
      </Solo>
    );
  }

  const locked = hasCode(error, 'GAME_LOCKED');
  const field = hasCode(error, 'NICKNAME_TAKEN') ? `Bu taxallus band. Boshqasini yozing, masalan ${name.trim().slice(0, 18)} 2.`
    : error instanceof ApiError ? error.fields['nickname'] : undefined;
  return (
    <Solo background="lime">
      <Decoration />
      <Sticker className="tilt-l">PIN {pinText(pin)}</Sticker>
      <form className="card solo__card" noValidate onSubmit={submit}>
        <h1 className="h1">{given ? 'Taxallusni sayt beradi' : 'Sizni qanday ataymiz?'}</h1>
        {error !== null && !field && <Notice tone="warn">{messageOf(error)}</Notice>}
        {given ? <p>Kirganingizda ismingiz chiqadi. Uni proyektordan toping.</p> : <Input id="ism" label="Taxallus" hint="Bu nom proyektorda chiqadi. Familiya yozmang." error={field} maxLength={20}
          autoComplete="off" placeholder="Masalan, Sevara" readOnly={busy} value={name}
          onChange={event => { setName(event.target.value); setError(null); }} />}
        <Button type="submit" kind="primary" block big network busy={busy} disabled={!given && !name.trim()}>
          {busy ? 'Kirilmoqda' : locked ? 'Yana urinish' : 'Kirish'}
        </Button>
        {!given && <Button icon="shuffle" block disabled={busy} onClick={() => { setName(randomNickname(name)); setError(null); }}>Tasodifiy taxallus</Button>}
      </form>
    </Solo>
  );
}
