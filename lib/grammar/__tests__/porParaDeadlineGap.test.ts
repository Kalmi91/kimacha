// User feedback FB865 (grammar-small-test:A2:pp-form-10): "La tarea es ___." wanted "para mañana", and nothing on the screen said
// that mañana belongs to the answer. The sentence shows mañana, the gap is para alone.
import type { FormItem, LessonBlock } from '../lessonTypes';

const lesson = require('@/data/games/grammar/es/por-para.json') as { body: LessonBlock[]; items: { id: string }[] };
const item = lesson.items.find((i) => i.id === 'pp-form-10') as unknown as FormItem;

describe('por-para: the deadline gap', () => {
  it('shows mañana in the sentence and asks for para alone', () => {
    expect(item.person).toBe('La tarea es ___ mañana.');
    expect(item.answer).toBe('para');
  });

  it('takes the whole expression too: the question asks for "the expression"', () => {
    expect(item.accept).toEqual(['para mañana']);
  });

  it('explains the wrong word the learner can type there', () => {
    expect(Object.keys(item.wrong ?? {})).toEqual(['por']);
  });

  it('the lesson table (and its deck) has the same row as the question', () => {
    const table = lesson.body.find((b) => b.kind === 'table' && b.id === item.table) as Extract<LessonBlock, { kind: 'table' }>;
    expect(table.rows).toContainEqual([item.person, item.answer]);
  });
});
