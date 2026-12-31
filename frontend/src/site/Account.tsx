import { useState } from 'react';
import { session, useTeacher } from '../api/session';
import { storage } from '../lib/storage';
import { clearDrafts, hasDrafts } from '../teacher/quiz/drafts';
import { Button } from '../ui/controls';
import { Icon, Spinner } from '../ui/Icon';
import { Menu } from '../ui/Menu';
import { Modal } from '../ui/Modal';

const initials = (name: string) => name.split(/\s+/).filter(Boolean).slice(0, 2).map(word => [...word][0]?.toUpperCase()).join('');

/** Hisob tugmasi: ism va chiqish. */
export function Account() {
  // Ochiq sahifa yangilanganda ism noma'lum: uni bilish uchun so'rov yuborilmaydi, brauzerda ham saqlanmaydi.
  const teacher = useTeacher();
  const [busy, setBusy] = useState(false);
  const [asking, setAsking] = useState(false);
  const name = teacher?.name ?? "O'qituvchi";

  const leave = async () => {
    setAsking(false);
    setBusy(true);
    try {
      await session.logout();
      clearDrafts(storage);
    } catch { /* internet uzildi: o'qituvchi hisobida qoladi, tugmani qayta bosadi */ } finally {
      setBusy(false);
    }
  };
  return (
    <>
      <Menu label={`Hisob: ${name}`} className="hisob" header={<><p className="strong hisob__toliq">{name}</p>{teacher && <p className="small muted hisob__toliq">{teacher.email}</p>}</>}
        items={[{ label: 'Chiqish', icon: 'exit', network: true, disabled: busy, onSelect: () => { if (hasDrafts(storage)) setAsking(true); else void leave(); } }]}>
        <span className="avatar" aria-hidden="true">{busy ? <Spinner /> : teacher ? initials(teacher.name) : <Icon name="users" />}</span>
        <span className="hisob__ism strong">{name}</span>
      </Menu>
      {asking && (
        <Modal title="Saqlanmagan savollar bor" onClose={() => setAsking(false)}
          text="Ular faqat shu brauzerda turibdi. Hisobdan chiqsangiz, o'chib ketadi. Saqlash uchun o'yinni tahrirlashga oching.">
          <div className="modal__acts">
            <Button kind="danger" network onClick={() => void leave()}>O'chirib chiqish</Button><Button onClick={() => setAsking(false)}>Qolish</Button>
          </div>
        </Modal>
      )}
    </>
  );
}
