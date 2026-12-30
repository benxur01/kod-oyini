import { useMutation } from '@tanstack/react-query';
import { useState } from 'react';
import { storage } from '../lib/storage';
import { Button } from '../ui/controls';
import { Logo } from '../ui/display';
import { Modal } from '../ui/Modal';
import { session, useTeacher } from './api';
import { clearDrafts, hasDrafts } from './quiz/drafts';

const initials = (name: string) => name.split(/\s+/).filter(Boolean).slice(0, 2).map(word => [...word][0]?.toUpperCase()).join('');

export function Topbar() {
  const teacher = useTeacher();
  const [asking, setAsking] = useState(false);
  const logout = useMutation({
    mutationFn: async () => {
      await session.logout();
      clearDrafts(storage);
    },
  });
  if (!teacher) return null;
  const leave = () => {
    setAsking(false);
    logout.mutate();
  };
  return (
    <header className="topbar"><div className="topbar__in">
      <Logo />
      <div className="topbar__user">
        <span className="avatar" aria-hidden="true">{initials(teacher.name)}</span><span className="topbar__name strong">{teacher.name}</span>
        <Button kind="link" icon="exit" network busy={logout.isPending} onClick={() => hasDrafts(storage) ? setAsking(true) : leave()}>Chiqish</Button>
      </div>
      {asking && (
        <Modal title="Saqlanmagan savollar bor" onClose={() => setAsking(false)}
          text="Ular faqat shu brauzerda turibdi. Hisobdan chiqsangiz, o'chib ketadi. Saqlash uchun o'yinni tahrirlashga oching.">
          <div className="modal__acts">
            <Button kind="danger" network onClick={leave}>O'chirib chiqish</Button><Button onClick={() => setAsking(false)}>Qolish</Button>
          </div>
        </Modal>
      )}
    </div></header>
  );
}
