// The typing round of the Hungarian placement test: who needs it, which five words, pass and the suggested level.

import { pcicItemsForLevel, setPcicTarget, type PcicItem } from '@/data/pcic';
import { placementPoolFor } from '../placementQuestions';
import {
  PLACEMENT_TYPING_COUNT,
  buildTypingQuestions,
  needsTypingRound,
  suggestedLevel,
  typingPassed,
} from '../placementTyping';

afterEach(() => setPcicTarget('es'));

const accented = (word: string) => /[áéíóöőúüű]/i.test(word);

describe('needsTypingRound', () => {
  it('only Hungarian placed at B2 or C1', () => {
    expect(needsTypingRound('hu', 'B2')).toBe(true);
    expect(needsTypingRound('hu', 'C1')).toBe(true);
    expect(needsTypingRound('hu', 'B1')).toBe(false);
    expect(needsTypingRound('es', 'B2')).toBe(false);
    expect(needsTypingRound('de', 'C1')).toBe(false);
  });
});

describe('buildTypingQuestions', () => {
  const pool = () => {
    setPcicTarget('hu', 'en');
    return placementPoolFor('B2', 'hu');
  };

  it('five questions, none already asked, the same seed gives the same list', () => {
    const p = pool();
    const first = buildTypingQuestions({ level: 'B2', target: 'hu', pool: p, used: new Set(), seed: 7 });
    expect(first).toHaveLength(PLACEMENT_TYPING_COUNT);
    for (const q of first) expect(q.prompt && q.answer).toBeTruthy();
    expect(buildTypingQuestions({ level: 'B2', target: 'hu', pool: p, used: new Set(), seed: 7 })).toEqual(first);
    const used = new Set(first.map((q) => `w:${q.itemId}`));
    const second = buildTypingQuestions({ level: 'B2', target: 'hu', pool: p, used, seed: 7 });
    expect(second).toHaveLength(PLACEMENT_TYPING_COUNT);
    for (const q of second) expect(used.has(`w:${q.itemId}`)).toBe(false);
  });

  it('words with an accented letter come first', () => {
    const p = pool();
    const qs = buildTypingQuestions({ level: 'B2', target: 'hu', pool: p, used: new Set(), seed: 3 });
    const flags = qs.map((q) => accented(q.answer));
    expect(flags).toEqual([...flags].sort((a, b) => Number(b) - Number(a)));
    expect(flags[0]).toBe(true);
  });

  it('[] when fewer than five can be built', () => {
    const p = pool();
    const few: PcicItem[] = pcicItemsForLevel('B2').slice(0, 4);
    expect(buildTypingQuestions({ level: 'B2', target: 'hu', pool: { ...p, items: few }, used: new Set(), seed: 1 })).toEqual([]);
    const used = new Set(p.items.slice(0, p.items.length - 4).map((i) => `w:${i.id}`));
    expect(buildTypingQuestions({ level: 'B2', target: 'hu', pool: p, used, seed: 1 })).toEqual([]);
  });
});

describe('typingPassed and suggestedLevel', () => {
  const levels = ['A1', 'A2', 'B1', 'B2', 'C1'] as const;
  const lv = [...levels];

  it('pass at 3 of 5', () => {
    expect(typingPassed(2)).toBe(false);
    expect(typingPassed(3)).toBe(true);
  });

  it('no round or passed: the placed level; failed: one lower, or the placed one if there is none', () => {
    expect(suggestedLevel(lv, 'B2')).toBe('B2');
    expect(suggestedLevel(lv, 'B2', { correct: 3, asked: 5 })).toBe('B2');
    expect(suggestedLevel(lv, 'B2', { correct: 2, asked: 5 })).toBe('B1');
    expect(suggestedLevel(['B2', 'C1'], 'B2', { correct: 0, asked: 5 })).toBe('B2');
  });
});
