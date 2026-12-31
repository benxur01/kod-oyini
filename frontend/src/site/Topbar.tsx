import { useSyncExternalStore } from 'react';
import { Link, useLocation } from 'react-router';
import { session } from '../api/session';
import { Logo } from '../ui/display';
import { Icon, type IconName } from '../ui/Icon';
import { Account } from './Account';
import { returnTo } from './returnTo';

const MENU: readonly { to: string; label: string; icon: IconName }[] = [
  { to: '/kashf-etish', label: 'Kashf etish', icon: 'compass' },
  { to: '/organish', label: "O'rganish", icon: 'book' },
  { to: '/oqituvchi', label: "O'ynash", icon: 'play' },
  { to: '/oqituvchi/yangi', label: 'Yaratish', icon: 'plus' },
  { to: '/', label: "Qo'shilish", icon: 'users' },
];

/**
 * Ochiq sahifalarning yuqori paneli: besh band va hisob. Tor ekranda bandlar ikkinchi qatorda, belgi va kichik yozuv
 * bo'lib turadi. O'yin ekranlarida, muharrirda va taxallus so'ralganda chiqmaydi, o'qituvchi sahifalarining o'z
 * paneli bor (Shell).
 *
 * PIN sahifasida ham turadi: butun sinf uni bir vaqtda ochadi, shuning uchun bu yerdan o'zicha so'rov yuborilmaydi va
 * o'qituvchi bo'lagi (react-query ham) chaqirilmaydi.
 */
export function Topbar() {
  const { pathname, state } = useLocation();
  const signedIn = useSyncExternalStore(session.subscribe, session.seemsSignedIn);
  const current = (to: string) => pathname === to ? 'page' : undefined;
  return (
    <header className="topbar"><div className="topbar__in">
      <Logo />
      <nav aria-label="Asosiy menyu" className="topbar__menu">
        <ul className="topbar__nav">
          {MENU.map(({ to, label, icon }) => (
            <li key={to}><Link to={to} className="topbar__link" aria-current={current(to)}><Icon name={icon} /><span>{label}</span></Link></li>
          ))}
        </ul>
      </nav>
      <div className="topbar__user">
        {signedIn ? <Account /> : (
          <>
            <Link to="/oqituvchi/kirish" state={returnTo(state)} className="topbar__link topbar__kirish" aria-current={current('/oqituvchi/kirish')}>Kirish</Link>
            <Link to="/oqituvchi/royxat" state={returnTo(state)} className="btn topbar__royxat" aria-current={current('/oqituvchi/royxat')}>Ro'yxatdan o'tish</Link>
          </>
        )}
      </div>
    </div></header>
  );
}
