// The one lesson the Grammar tab offers under the level buttons: the first lesson of the level that is started but not
// finished, else the first untouched one, in teaching order. A lesson the learner proved in a test is skipped.

export interface LessonStanding {
  id: string;
  done: boolean;
  started: boolean;
}

export function nextLesson(lessons: readonly LessonStanding[]): { id: string; resume: boolean } | null {
  const open = lessons.filter((l) => !l.done);
  const pick = open.find((l) => l.started) ?? open[0];
  return pick ? { id: pick.id, resume: pick.started } : null;
}
