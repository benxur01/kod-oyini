import { useMutation } from '@tanstack/react-query';
import { messageOf } from '../api/http';
import { Button } from '../ui/controls';
import { Notice } from '../ui/display';
import { Modal } from '../ui/Modal';

export function DeleteDialog({ title, text, local = false, remove, onClose }:
  { title: string; text: string; /** Serverda yo'q: internetsiz ham o'chadi */ local?: boolean; remove(): Promise<void>; onClose(): void }) {
  const work = useMutation({ mutationFn: remove, onSuccess: onClose });
  return (
    <Modal title={title} text={text} onClose={onClose}>
      {work.isError && <Notice tone="bad">{messageOf(work.error)}</Notice>}
      <div className="modal__acts">
        <Button kind="danger" network={!local} busy={work.isPending} onClick={() => work.mutate()}>O'chirish</Button><Button onClick={onClose}>Qoldirish</Button>
      </div>
    </Modal>
  );
}
