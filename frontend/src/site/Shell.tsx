import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router';
import { Input } from '../ui/controls';
import { Logo, Page } from '../ui/display';
import { Icon, type IconName } from '../ui/Icon';
import { Account } from './Account';

const LIBRARY = '/oqituvchi';

const SECTIONS: readonly { to: string; label: string; icon: IconName; /** Shu bo'limning ichki sahifalari */ inside?: RegExp }[] = [
  { to: '/kashf-etish', label: 'Kashf etish', icon: 'compass' },
  { to: LIBRARY, label: "O'yinlarim", icon: 'grid', inside: /^\/oqituvchi\/(yangi$|oyinlar\/)/ },
  { to: '/oqituvchi/hisobotlar', label: 'Hisobotlar', icon: 'chart', inside: /^\/oqituvchi\/hisobot\// },
];

/**
 * Kirgan o'qituvchining sahifasi: tepada qidiruv, "Yaratish" va hisob, chapda bo'limlar. Tor ekranda bo'limlar pastda
 * turadi. Kashf etish ham shundan foydalanadi, shuning uchun bu yerda o'qituvchi bo'lagidan hech narsa olinmaydi.
 */
export function Shell({ children }: { children: ReactNode }) {
  const { pathname } = useLocation();
  return (
    <Page className="qobiq">
      <header className="topbar"><div className="topbar__in">
        <Link to="/" className="qobiq__logo" title="Bosh sahifa"><Logo /></Link>
        <Search />
        <Link to="/oqituvchi/yangi" className="btn btn--primary qobiq__yaratish"><Icon name="plus" /><span>Yaratish</span></Link>
        <Account />
      </div></header>
      <div className="qobiq__tana">
        <nav className="yon" aria-label="Asosiy menyu">
          <ul>
            {SECTIONS.map(({ to, label, icon, inside }) => (
              <li key={to}><Link to={to} className="yon__band" aria-current={pathname === to ? 'page' : inside?.test(pathname) || undefined}><Icon name={icon} /><span>{label}</span></Link></li>
            ))}
          </ul>
        </nav>
        <main className="wrap">{children}</main>
      </div>
    </Page>
  );
}

const TYPING = 300;

/** O'z o'yinlari orasidan. O'yinlarim sahifasida yozgan sari saralaydi, boshqa joyda Enter o'sha sahifaga olib boradi. */
function Search() {
  const { pathname } = useLocation();
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const here = pathname === LIBRARY;
  const q = here ? params.get('q') ?? '' : '';
  const [text, setText] = useState(q);
  /** Manzilga o'zimiz yozgan oxirgi so'z: u qaytib kelganda, shu orada yozilgani o'chib ketmasin. */
  const written = useRef(q);

  useEffect(() => {
    if (q === written.current) return;
    written.current = q;
    setText(q);
  }, [q]);

  const go = (words: string, replace: boolean) => {
    written.current = words;
    void navigate(words ? `${LIBRARY}?${new URLSearchParams({ q: words })}` : LIBRARY, { replace });
  };
  useEffect(() => {
    const words = text.trim();
    if (!here || words === written.current) return;
    const timer = setTimeout(() => go(words, true), TYPING);
    return () => clearTimeout(timer);
  });

  const submit = (event: FormEvent) => {
    event.preventDefault();
    go(text.trim(), here);
  };
  return (
    <form className="search" role="search" onSubmit={submit}>
      <Input id="qidir" label="O'yin qidirish" hideLabel icon="search" type="search" placeholder="O'yinlarimdan qidirish" autoComplete="off" value={text}
        onChange={event => setText(event.target.value)} />
    </form>
  );
}
