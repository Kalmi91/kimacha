// The adaptive placement test's ladder step,
// on simulated answer sequences: all right -> B2, all wrong -> A1, mixed -> intermediate level,
// and never more than 24 questions.

import type { PcicLevel } from '@/data/pcic';
import { mulberry32 } from '@/lib/shuffle';
import {
  PLACEMENT_BLOCK,
  PLACEMENT_MAX_QUESTIONS,
  placedLevel,
  placementAnswer,
  placementAnyCorrect,
  placementBreakdown,
  placementFinish,
  placementStart,
  placementVerdict,
  type PlacementState,
} from '../placement';

const LEVELS: PcicLevel[] = ['A1', 'A2', 'B1', 'B2'];

/** Plays through the ladder: the `policy` answers based on the current level and the question index. */
function play(levels: PcicLevel[], policy: (level: PcicLevel, asked: number) => boolean): PlacementState {
  let state = placementStart(levels);
  for (let guard = 0; !state.done && guard < 100; guard++) {
    state = placementAnswer(state, policy(state.current, state.asked));
  }
  return state;
}

/** The answers of one ladder step (6): the given number right, then wrong. */
const answers = (right: number) => Array.from({ length: PLACEMENT_BLOCK }, (_, i) => i < right);

/** The given answer sequence on the levels, consumed in order (separately per level). */
function scripted(plan: Partial<Record<PcicLevel, boolean[]>>) {
  const used: Partial<Record<PcicLevel, number>> = {};
  return (level: PcicLevel) => {
    const at = used[level] ?? 0;
    used[level] = at + 1;
    return plan[level]?.[at] ?? false;
  };
}

describe('placementVerdict', () => {
  it('at 6 questions per step: 5+ up, 3-4 middle, 2- down', () => {
    expect(placementVerdict({ asked: 6, correct: 6 })).toBe('pass');
    expect(placementVerdict({ asked: 6, correct: 5 })).toBe('pass');
    expect(placementVerdict({ asked: 6, correct: 4 })).toBe('mixed');
    expect(placementVerdict({ asked: 6, correct: 3 })).toBe('mixed');
    expect(placementVerdict({ asked: 6, correct: 2 })).toBe('fail');
    expect(placementVerdict({ asked: 6, correct: 0 })).toBe('fail');
  });

  it('at two steps (12 questions): 10+ up, 5-9 middle, 4- down', () => {
    expect(placementVerdict({ asked: 12, correct: 10 })).toBe('pass');
    expect(placementVerdict({ asked: 12, correct: 9 })).toBe('mixed');
    expect(placementVerdict({ asked: 12, correct: 5 })).toBe('mixed');
    expect(placementVerdict({ asked: 12, correct: 4 })).toBe('fail');
  });
});

describe('placementStart', () => {
  it('starts from A2', () => {
    expect(placementStart(LEVELS).current).toBe('A2');
  });

  it('if there is no A2 data, from the lowest measurable level', () => {
    expect(placementStart(['A1', 'B1']).current).toBe('A1');
    expect(placementStart(['B1']).current).toBe('B1');
  });
});

describe('simulated answer rows (A1-B2)', () => {
  it('all right -> B2, stops at the top level (18 questions)', () => {
    const end = play(LEVELS, () => true);
    expect(end.done).toBe(true);
    expect(end.placed).toBe('B2');
    expect(end.asked).toBe(18);
  });

  it('all wrong -> A1, stops at the bottom level (12 questions)', () => {
    const end = play(LEVELS, () => false);
    expect(end.placed).toBe('A1');
    expect(end.asked).toBe(12);
  });

  it('knows A2, not B1 -> A2, decided between two neighboring levels (12 questions)', () => {
    const end = play(LEVELS, (level) => LEVELS.indexOf(level) <= 1);
    expect(end.placed).toBe('A2');
    expect(end.asked).toBe(12);
    expect(placementBreakdown(end)).toEqual([
      { level: 'A2', correct: 6, asked: 6 },
      { level: 'B1', correct: 0, asked: 6 },
    ]);
  });

  it('knows up to B1 -> B1 (18 questions)', () => {
    const end = play(LEVELS, (level) => LEVELS.indexOf(level) <= 2);
    expect(end.placed).toBe('B1');
    expect(end.asked).toBe(18);
  });

  it('fails A2, knows A1 -> A1', () => {
    const end = play(LEVELS, (level) => level === 'A1');
    expect(end.placed).toBe('A1');
    expect(end.asked).toBe(12);
    expect(placementBreakdown(end)).toEqual([
      { level: 'A1', correct: 6, asked: 6 },
      { level: 'A2', correct: 0, asked: 6 },
    ]);
  });

  it('A2 5/6, B1 2/6 -> A2 (the example of the screen description)', () => {
    const end = play(LEVELS, scripted({ A2: answers(5), B1: answers(2) }));
    expect(end.placed).toBe('A2');
    expect(placementBreakdown(end).map((b) => `${b.level} ${b.correct}/${b.asked}`)).toEqual(['A2 5/6', 'B1 2/6']);
  });
});

describe('middle result (3 out of 6)', () => {
  it('after the step it does not decide yet: stays on the same level', () => {
    let state = placementStart(LEVELS);
    for (const ok of answers(3)) state = placementAnswer(state, ok);
    expect(state.done).toBe(false);
    expect(state.current).toBe('A2');
    expect(state.asked).toBe(6);
    expect(state.blockAsked).toBe(0);
  });

  it('the second step decides together: 10/12 -> up', () => {
    const end = play(LEVELS, scripted({ A2: [...answers(4), ...answers(6)], B1: answers(2) }));
    expect(end.placed).toBe('A2');
    expect(placementBreakdown(end)[0]).toEqual({ level: 'A2', correct: 10, asked: 12 });
    expect(end.tallies.B1).toEqual({ asked: 6, correct: 2 });
  });

  it('the second step decides together: 4/12 -> down', () => {
    const end = play(LEVELS, scripted({ A2: [...answers(3), ...answers(1)], A1: answers(6) }));
    expect(end.placed).toBe('A1');
    expect(end.tallies.A2).toEqual({ asked: 12, correct: 4 });
  });

  it('6/12 stops at that level', () => {
    const end = play(LEVELS, scripted({ A2: [...answers(3), ...answers(3)] }));
    expect(end.placed).toBe('A2');
    expect(end.asked).toBe(12);
  });
});

describe('at most 24 questions', () => {
  it('after the 4th step it stops even if there would be an upper level', () => {
    // A2: 4/6 + 6/6 = 10/12 moves up; B1: 3/6 + 3/6 = 6/12 intermediate: 24 questions.
    const end = play(LEVELS, scripted({ A2: [...answers(4), ...answers(6)], B1: [...answers(3), ...answers(3)] }));
    expect(end.asked).toBe(PLACEMENT_MAX_QUESTIONS);
    expect(end.done).toBe(true);
    expect(end.placed).toBe('B1');
  });

  it('with random answers it never exceeds 24 questions, and it always gets decided', () => {
    for (let seed = 1; seed <= 300; seed++) {
      const rng = mulberry32(seed);
      // A different hit rate per level (out of 0, 0.3, 0.6, 0.9), so that every branch gets its turn.
      const rate = Object.fromEntries(LEVELS.map((l) => [l, [0, 0.3, 0.6, 0.9][Math.floor(rng() * 4)]])) as Record<PcicLevel, number>;
      const end = play(LEVELS, (level) => rng() < rate[level]);
      expect(end.done).toBe(true);
      expect(end.asked).toBeLessThanOrEqual(PLACEMENT_MAX_QUESTIONS);
      expect(end.asked % PLACEMENT_BLOCK).toBe(0);
      expect(LEVELS).toContain(end.placed);
    }
  });
});

describe('fewer levels', () => {
  it('es→en (A1, A2, B1): all right -> B1', () => {
    const end = play(['A1', 'A2', 'B1'], () => true);
    expect(end.placed).toBe('B1');
    expect(end.asked).toBe(12);
  });

  it('it stops even with a single level', () => {
    const end = play(['A1'], () => true);
    expect(end.placed).toBe('A1');
    expect(end.asked).toBe(PLACEMENT_BLOCK);
  });
});

describe('placementFinish / placedLevel', () => {
  it('early close gives a suggestion from the measurement so far', () => {
    let state = placementStart(LEVELS);
    for (const ok of answers(5)) state = placementAnswer(state, ok);
    expect(state.current).toBe('B1');
    const end = placementFinish(state);
    expect(end).toMatchObject({ done: true, placed: 'A2' });
  });

  it('if nothing is measured, the lowest level', () => {
    expect(placedLevel({ levels: LEVELS, tallies: {} })).toBe('A1');
  });

  it('a further answer does not change the closed state', () => {
    const end = play(LEVELS, () => true);
    expect(placementAnswer(end, false)).toBe(end);
  });
});

describe('placementAnyCorrect', () => {
  it('is false for a fresh state and after only wrong answers, true after one correct answer', () => {
    const fresh = placementStart(LEVELS);
    expect(placementAnyCorrect(fresh)).toBe(false);
    const wrong = placementAnswer(placementAnswer(fresh, false), false);
    expect(placementAnyCorrect(wrong)).toBe(false);
    expect(placementAnyCorrect(placementAnswer(wrong, true))).toBe(true);
  });
});
