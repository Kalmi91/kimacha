import { addDays, sm2NewCard, sm2Review } from '../sm2';
import { NEW_WORDS_PER_ROUND, answerHead, buildRound } from './ladder';
import type { BioProgress, BioQueueItem, BioWord } from './types';

const word = (i: number, tipo: 'eco' | 'gen'): BioWord => ({ id: `${tipo}${i}`, es: `el ${tipo}${i}`, hu: `h${i}`, pos: 'sust', tipo, ej: '' });
// data order is eco first, as the build script writes it
const WORDS: BioWord[] = [...Array.from({ length: 15 }, (_, i) => word(i, 'eco')), ...Array.from({ length: 5 }, (_, i) => word(i, 'gen'))];
const TODAY = '2026-12-10';

const item = (id: string, step: 1 | 2 | 3, review = false): BioQueueItem => ({ id, step, review });

describe('buildRound', () => {
  it('holds 10 new words, eco first, in data order', () => {
    const q = buildRound(WORDS, new Map(), TODAY);
    expect(q.map((i) => i.id)).toEqual(WORDS.slice(0, NEW_WORDS_PER_ROUND).map((w) => w.id));
    expect(q.every((i) => i.step === 1 && !i.review)).toBe(true);
    expect(q.every((i) => i.id.startsWith('eco'))).toBe(true);
  });

  it('puts due reviews first (step 3) and skips reviews that are not due', () => {
    const graduated = sm2Review(sm2NewCard('eco0'), 'good', '2026-12-01'); // due 2026-12-02
    const later = { ...graduated, due: addDays(TODAY, 5) };
    const progress = new Map<string, BioProgress>([
      ['eco0', { id: 'eco0', step: 3, card: graduated }],
      ['eco1', { id: 'eco1', step: 3, card: { ...later, itemId: 'eco1' } }],
    ]);
    const q = buildRound(WORDS, progress, TODAY);
    expect(q[0]).toEqual({ id: 'eco0', step: 3, review: true });
    expect(q.map((i) => i.id)).not.toContain('eco1');
    // 10 new words still follow (eco1 is on neither list, eco0 is a review)
    expect(q.filter((i) => !i.review)).toHaveLength(NEW_WORDS_PER_ROUND);
    expect(q.map((i) => i.id)).toContain('eco11');
  });

  it('resumes a word on the rung it was left at and keeps the ladder at the new-word limit', () => {
    const progress = new Map<string, BioProgress>([['eco0', { id: 'eco0', step: 2 }]]);
    const q = buildRound(WORDS, progress, TODAY);
    expect(q[0]).toEqual({ id: 'eco0', step: 2, review: false });
    expect(q.filter((i) => !i.review)).toHaveLength(NEW_WORDS_PER_ROUND);
    expect(q.filter((i) => i.id === 'eco0')).toHaveLength(1);
  });

  it('is empty when everything is learned and nothing is due', () => {
    const card = { ...sm2Review(sm2NewCard('x'), 'good', TODAY), due: addDays(TODAY, 3) };
    const progress = new Map(WORDS.map((w) => [w.id, { id: w.id, step: 3 as const, card: { ...card, itemId: w.id } }]));
    expect(buildRound(WORDS, progress, TODAY)).toEqual([]);
  });
});

describe('answerHead', () => {
  it('climbs 1 -> 2 -> 3 for the same word, right after each other', () => {
    let q = [item('a', 1), item('b', 1)];
    let r = answerHead(q, true);
    expect(r.queue).toEqual([item('a', 2), item('b', 1)]);
    expect(r.effect).toEqual({ kind: 'advance', id: 'a', step: 2 });
    r = answerHead(r.queue, true);
    expect(r.queue).toEqual([item('a', 3), item('b', 1)]);
    expect(r.effect).toEqual({ kind: 'advance', id: 'a', step: 3 });
    q = r.queue;
    r = answerHead(q, true);
    expect(r.queue).toEqual([item('b', 1)]);
    expect(r.effect).toEqual({ kind: 'graduate', id: 'a' });
  });

  it('brings a wrong rung back later in the round, the word cannot finish before it is right', () => {
    const q = [item('a', 2), item('b', 1), item('c', 1), item('d', 1), item('e', 1)];
    const r = answerHead(q, false);
    expect(r.effect).toEqual({ kind: 'none' });
    expect(r.queue.map((i) => `${i.id}${i.step}`)).toEqual(['b1', 'c1', 'd1', 'a2', 'e1']);
    expect(r.queue.some((i) => i.id === 'a' && i.step === 2)).toBe(true);
  });

  it('a wrong answer on the only item repeats it', () => {
    expect(answerHead([item('a', 3)], false).queue).toEqual([item('a', 3)]);
  });

  it('a review card: right = good, first wrong = again once and it comes back until right', () => {
    const q = [item('a', 3, true), item('b', 3, true)];
    expect(answerHead(q, true)).toEqual({ queue: [item('b', 3, true)], effect: { kind: 'grade', id: 'a', grade: 'good' } });

    const miss1 = answerHead(q, false);
    expect(miss1.effect).toEqual({ kind: 'grade', id: 'a', grade: 'again' });
    expect(miss1.queue).toEqual([item('b', 3, true), { ...item('a', 3, true), missed: true }]);

    const miss2 = answerHead([{ ...item('a', 3, true), missed: true }], false);
    expect(miss2.effect).toEqual({ kind: 'none' });
    expect(miss2.queue).toHaveLength(1);

    const fixed = answerHead([{ ...item('a', 3, true), missed: true }], true);
    expect(fixed.queue).toEqual([]);
    expect(fixed.effect).toEqual({ kind: 'grade', id: 'a', grade: 'good' });
  });

  it('leaves an empty queue alone', () => {
    expect(answerHead([], true)).toEqual({ queue: [], effect: { kind: 'none' } });
  });
});
