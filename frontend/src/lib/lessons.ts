interface LessonTask {
  lesson: number;
  lessonTitle: string;
}

export interface Lesson<T extends LessonTask> {
  number: number;
  title: string;
  tasks: T[];
}

/** Tayyor topshiriqlar darslarga ajratiladi, server bergan tartib saqlanadi. */
export function byLesson<T extends LessonTask>(tasks: readonly T[]): Lesson<T>[] {
  const lessons = new Map<number, Lesson<T>>();
  for (const task of tasks) {
    const lesson = lessons.get(task.lesson) ?? { number: task.lesson, title: task.lessonTitle, tasks: [] };
    lesson.tasks.push(task);
    lessons.set(task.lesson, lesson);
  }
  return [...lessons.values()];
}
