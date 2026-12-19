// One lesson % (inside the lesson = the course list) and a task fill from the best round of the exercise.
// Kálmán 2026-12-19, rows 858/859: "a" = everywhere the best round's score, 10/10 = a full task.

import { isA2Topic } from '../a2Practice';
import { exerciseBestShare, exerciseBestKey, rightKey, exerciseBestRow, type PracticeRow } from '../lessonPractice';
import { kindBestKey, lessonBadgePercent, lessonScoresByTopic, topicLessonPercent } from '../lessonScore';
import { doneGrammarTopicProgress, hasLesson, lessonKinds, syllabusForLevel } from '../syllabus';

type Row = { itemId: string; state: string; data: unknown };

const A2_TOPICS = ['saber-conocer', 'haber-impersonal-tiempos', 'por-para'];
const OTHER = syllabusForLevel('A1', 'es').filter((t) => hasLesson('es', t.id) && !isA2Topic(t.id)).map((t) => t.id).slice(0, 2);

const best = (topic: string, kind: string, correct: number, total: number): Row => ({ itemId: kindBestKey(topic, kind as never), state: 'best', data: { correct, total } });
const done = (topic: string, kind: string, correct: number, total: number): Row => ({ itemId: `${topic}:${kind}`, state: 'done', data: { correct, total } });
const count = (topic: string, answered: number, correct: number): Row[] => [
  { itemId: `${topic}:answered`, state: 'count', data: answered },
  { itemId: `${topic}:correct`, state: 'count', data: correct },
];

/** The course tab's own per-topic value (app/(tabs)/course.tsx load + lessonPcts). */
function courseValue(rows: Row[], id: string): number | null {
  const percents = lessonScoresByTopic(rows, (t) => lessonKinds('es', t));
  const p = doneGrammarTopicProgress('es', rows).get(id);
  return lessonBadgePercent(percents.get(id) ?? null, p?.correct, p?.total);
}

describe('topicLessonPercent equals the course list value', () => {
  const rows: Row[] = [];
  for (const id of [...A2_TOPICS, ...OTHER]) {
    const kinds = lessonKinds('es', id);
    kinds.slice(0, 2).forEach((k, i) => {
      rows.push(best(id, k, 7 - i, 10));
      rows.push(done(id, k, 7 - i, 10));
    });
  }
  rows.push(...count('some-old-topic', 10, 5));
  // a lesson with only the old counters
  if (OTHER[0]) rows.push(...count(OTHER[0], 20, 11));
  // a lesson with a done row and no counters
  rows.push(done(A2_TOPICS[2], 'choice', 8, 10));

  it('has topics to compare', () => {
    expect(OTHER.length).toBeGreaterThan(0);
  });
  it.each([...A2_TOPICS, ...OTHER])('%s', (id) => {
    expect(topicLessonPercent(rows, 'es', id)).toBe(courseValue(rows, id));
  });
  it('is null for a lesson with no progress, like the course', () => {
    expect(topicLessonPercent([], 'es', 'saber-conocer')).toBeNull();
    expect(courseValue([], 'saber-conocer')).toBeNull();
  });
  it('ignores the other lessons rows', () => {
    const one = topicLessonPercent(rows, 'es', 'saber-conocer');
    expect(topicLessonPercent(rows.filter((r) => r.itemId.startsWith('saber-conocer')), 'es', 'saber-conocer')).toBe(one);
  });
  it('a 70% lesson reads 70', () => {
    const kinds = lessonKinds('es', 'saber-conocer');
    const seeded = kinds.map((k) => best('saber-conocer', k, 7, 10));
    expect(topicLessonPercent(seeded, 'es', 'saber-conocer')).toBe(70);
  });
});

describe('exerciseBestShare', () => {
  const T = 'haber-impersonal-tiempos';
  const row = (correct: number, total: number): PracticeRow => ({ itemId: exerciseBestKey(T, 'pick'), state: 'best', data: { v: 1, correct, total } });

  it('the new row wins', () => {
    const rows = [row(10, 10), best(T, 'choice', 3, 10)];
    expect(exerciseBestShare(rows, T, 'pick', ['choice'], 0.1)).toBe(1);
  });
  it('the new row is a share of the round, not of the items', () => {
    expect(exerciseBestShare([row(7, 10)], T, 'pick', [], 0)).toBeCloseTo(0.7);
  });
  it('without it the best of the old kinds counts', () => {
    const rows = [best(T, 'choice', 6, 10), best(T, 'article', 9, 10)];
    expect(exerciseBestShare(rows, T, 'pick', ['choice', 'article'], 0.1)).toBeCloseTo(0.9);
  });
  it('without any it falls back to the item coverage', () => {
    expect(exerciseBestShare([], T, 'pick', ['choice'], 0.4)).toBeCloseTo(0.4);
  });
  it('the best row keeps the better score', () => {
    const was = row(9, 10);
    expect(exerciseBestRow([was], T, 'pick', 6, 10).data).toEqual({ v: 1, correct: 9, total: 10 });
    expect(exerciseBestRow([was], T, 'pick', 10, 10).data).toEqual({ v: 1, correct: 10, total: 10 });
    expect(exerciseBestRow([], T, 'pick', 4, 10)).toEqual({ itemId: `${rightKey(T, 'pick')}:best`, state: 'best', data: { v: 1, correct: 4, total: 10 } });
  });
});
