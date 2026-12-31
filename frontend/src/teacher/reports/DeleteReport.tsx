import { useQueryClient } from '@tanstack/react-query';
import { teacherApi } from '../api';
import { DeleteDialog } from '../DeleteDialog';

export function DeleteReport({ gameId, onDeleted, onClose }: { gameId: string; onDeleted(): unknown; onClose(): void }) {
  const queries = useQueryClient();
  const remove = async () => {
    await teacherApi.deleteGame(gameId);
    // "Oxirgi o'yin" va "necha marta o'ynalgan" ham almashadi.
    void queries.invalidateQueries({ queryKey: ['quizzes'] });
    await onDeleted();
  };
  return (
    <DeleteDialog title="Hisobot o'chirilsinmi?" remove={remove} onClose={onClose}
      text="O'quvchilarning taxallusi, kodi va ballari butunlay o'chadi. Buni qaytarib bo'lmaydi. O'yin savollari qoladi." />
  );
}
