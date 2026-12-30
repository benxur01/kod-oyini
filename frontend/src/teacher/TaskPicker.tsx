import { useQuery } from '@tanstack/react-query';
import { useMemo } from 'react';
import { messageOf } from '../api/http';
import type { LibraryTask } from '../api/types';
import { Button } from '../ui/controls';
import { EmptyState } from '../ui/display';
import { teacherApi } from './api';

interface Lesson {
  number: number;
  title: string;
  tasks: LibraryTask[];
}

function byLesson(tasks: LibraryTask[]): Lesson[] {
  const lessons = new Map<number, Lesson>();
  for (const task of tasks) {
    const lesson = lessons.get(task.lesson) ?? { number: task.lesson, title: task.lessonTitle, tasks: [] };
    lesson.tasks.push(task);
    lessons.set(task.lesson, lesson);
  }
  return [...lessons.values()];
}

/** Tayyor 50 topshiriqdan tanlash. Tanlov doim darslar tartibida qaytadi: oson savollar oldin keladi. */
export function TaskPicker({ chosen, onChange }: { chosen: readonly string[]; onChange(ids: string[]): void }) {
  const library = useQuery({ queryKey: ['library'], queryFn: teacherApi.library, staleTime: Infinity });
  const lessons = useMemo(() => byLesson(library.data ?? []), [library.data]);
  const selected = useMemo(() => new Set(chosen), [chosen]);
  const toggle = (ids: string[], on: boolean) =>
    onChange((library.data ?? []).map(task => task.id).filter(id => ids.includes(id) ? on : selected.has(id)));
  return (
    <>
      <p className="field__label" id="tanlash">Tayyor topshiriqlar</p>
      <div className="picker" role="group" aria-labelledby="tanlash" tabIndex={-1}>
        {library.isPending ? <EmptyState busy title="Topshiriqlar yuklanmoqda" />
          : library.isError ? (
            <EmptyState icon="warn" error title="Topshiriqlar ochilmadi" text={messageOf(library.error)}>
              <Button icon="refresh" network onClick={() => void library.refetch()}>Qayta urinish</Button>
            </EmptyState>
          ) : lessons.map(lesson => <LessonRows key={lesson.number} lesson={lesson} chosen={selected} onToggle={toggle} />)}
      </div>
    </>
  );
}

function LessonRows({ lesson, chosen, onToggle }: { lesson: Lesson; chosen: ReadonlySet<string>; onToggle(ids: string[], on: boolean): void }) {
  const ids = lesson.tasks.map(task => task.id);
  const count = ids.filter(id => chosen.has(id)).length;
  return (
    <div className="picker__lesson">
      <label className="picker__row picker__head">
        <input type="checkbox" checked={count === ids.length} ref={box => { if (box) box.indeterminate = count > 0 && count < ids.length; }}
          onChange={() => onToggle(ids, count < ids.length)} />
        <span>{lesson.number}-dars: {lesson.title}</span><span className="picker__count">{count} / {ids.length}</span>
      </label>
      <div className="picker__tasks">
        {lesson.tasks.map(task => (
          <label key={task.id} className="picker__row">
            <input type="checkbox" checked={chosen.has(task.id)} onChange={event => onToggle([task.id], event.target.checked)} />
            <span>{task.title}</span>
          </label>
        ))}
      </div>
    </div>
  );
}
