// Part 1 of the A2 engine: practiceFor and the lazy loading of the 24 format 2 files.
let loaded = 0;
jest.mock('@/data/grammar/practice/es/saber-conocer.json', () => {
  loaded += 1;
  return jest.requireActual('@/data/grammar/practice/es/saber-conocer.json');
});

import { getGrammarTopicIds } from '@/lib/games/content';
import { A2_TOPICS } from '../a2Practice';
import { PRACTICE_TOPIC, practiceFor } from '../lessonPractice';

// exercises taken out of a lesson on learner feedback (FB839, FB847), see fb1217Grammar.test.ts
const TAKEN_OUT: Record<string, string[]> = { 'futuro-simple': ['match'], 'indefinido-regular': ['why'], 'indefinido-irregular': ['why'] };

describe('practiceFor for the A2 lessons', () => {
  it('reads no file before its lesson is opened', () => {
    expect(loaded).toBe(0);
    expect(practiceFor('es', 'saber-conocer')).not.toBeNull();
    expect(loaded).toBe(1);
    practiceFor('es', 'saber-conocer');
    expect(loaded).toBe(1);
  });

  it('gives the practice for all 25 lessons and null for every other lesson and language', () => {
    expect(A2_TOPICS).toHaveLength(24);
    for (const id of [PRACTICE_TOPIC, ...A2_TOPICS]) {
      const p = practiceFor('es', id);
      expect(p).not.toBeNull();
      expect(p!.topic).toBe(id);
    }
    for (const id of getGrammarTopicIds('es')) {
      if (id !== PRACTICE_TOPIC && !A2_TOPICS.includes(id)) expect(practiceFor('es', id)).toBeNull();
    }
    for (const lang of ['en', 'hu', 'de']) for (const id of A2_TOPICS) expect(practiceFor(lang, id)).toBeNull();
    expect(practiceFor('es', 'no-such-lesson')).toBeNull();
  });

  it('has the 6 exercises of the draft, no choice and no opencloze, and every lesson has its old kinds', () => {
    for (const id of A2_TOPICS) {
      const p = practiceFor('es', id)!;
      const taken = TAKEN_OUT[id] ?? [];
      expect(p.exercises.map((e) => e.id)).toEqual(['pick', 'match', 'why', 'order', 'trans', 'transform'].filter((e) => !taken.includes(e)));
      expect(p.a2!.cats.length).toBeGreaterThan(0);
      expect(p.legacyKinds!.length).toBeGreaterThan(0);
    }
  });
});
