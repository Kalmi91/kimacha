// The practice rounds in parts (kindRounds.ts) and the lesson test that remembers what it asked (askedAfterTest).

import { KIND_ROUND_MAX, kindRoundSize, pickKindRound } from '../kindRounds';
import { askedAfterTest, buildLessonTest, LESSON_TEST_SIZE } from '../lessonTest';
import { lessonFor } from '../syllabus';

const pool = (n: number) => Array.from({ length: n }, (_, i) => ({ item: { id: `q${i}` } }));
const ids = (round: { item: { id: string } }[]) => round.map((r) => r.item.id);

describe('kindRoundSize', () => {
  it('halves a Spanish pool over 7, at most 10 items', () => {
    expect(kindRoundSize('choice', 12, 'es')).toBe(6);
    expect(kindRoundSize('fix', 11, 'es')).toBe(6);
    expect(kindRoundSize('order', 40, 'es')).toBe(KIND_ROUND_MAX);
  });

  it('plays a small pool, the match and other languages whole', () => {
    expect(kindRoundSize('choice', 7, 'es')).toBe(7);
    expect(kindRoundSize('match', 12, 'es')).toBe(12);
    expect(kindRoundSize('choice', 12, 'de')).toBe(12);
  });

  it('keeps the rewrite rounds of 10 in every language', () => {
    expect(kindRoundSize('transform', 50, 'de')).toBe(10);
    expect(kindRoundSize('transform', 10, 'de')).toBe(10);
    expect(kindRoundSize('transform', 10, 'es')).toBe(5);
  });
});

describe('pickKindRound', () => {
  it('the second round brings the items the first one left out', () => {
    const first = ids(pickKindRound(pool(12), {}, 6, 1));
    const seen = Object.fromEntries(first.map((id) => [id, 1]));
    const second = ids(pickKindRound(pool(12), seen, 6, 2));
    expect(new Set([...first, ...second]).size).toBe(12);
  });

  it('the same seed gives the same round', () => {
    expect(ids(pickKindRound(pool(12), {}, 6, 5))).toEqual(ids(pickKindRound(pool(12), {}, 6, 5)));
  });
});

describe('askedAfterTest', () => {
  const lesson = lessonFor('es', 'presente-regular')!;
  const test = (seed: number, size?: number) => buildLessonTest(lesson, { seed, learnedLang: 'es', contentLang: 'en', ...(size ? { size } : {}) }).map((q) => q.id);
  const all = test(1, Number.MAX_SAFE_INTEGER);

  it('collects the asked questions of the pass', () => {
    const [a, b] = [all.slice(0, LESSON_TEST_SIZE), all.slice(5, 5 + LESSON_TEST_SIZE)];
    expect(new Set(askedAfterTest(lesson, a, b, 'es', 'en'))).toEqual(new Set([...a, ...b]));
  });

  it('starts a new pass once everything was asked, and forgets removed questions', () => {
    const last = all.slice(-LESSON_TEST_SIZE);
    expect(askedAfterTest(lesson, all, last, 'es', 'en')).toEqual(last);
    expect(askedAfterTest(lesson, ['gone'], last, 'es', 'en')).not.toContain('gone');
  });
});
