// The typing round at the end of the Hungarian placement test: a learner placed at B2 or C1 also types five words of
// that level. If it does not go, the suggestion is one level lower (the placed level stays one tap away). Pure module.

import type { PcicLevel, PcicTarget } from '@/data/pcic';
import { activeSourceFor } from '@/lib/languagePair';
import { wordIn } from '@/lib/pcicItemText';
import { hashString, shuffleArray } from '@/lib/shuffle';
import type { PlacementPool } from './placementQuestions';

export const PLACEMENT_TYPING_LEVELS: PcicLevel[] = ['B2', 'C1'];
export const PLACEMENT_TYPING_COUNT = 5;
export const PLACEMENT_TYPING_PASS = 3;

const ACCENTED = /[áéíóöőúüű]/i;

export interface PlacementTypingQuestion {
  itemId: string;
  prompt: string;
  hint?: string;
  answer: string;
}

export function needsTypingRound(target: PcicTarget, placed: PcicLevel): boolean {
  return target === 'hu' && PLACEMENT_TYPING_LEVELS.includes(placed);
}

interface BuildTypingInput {
  level: PcicLevel;
  target: PcicTarget;
  pool: PlacementPool;
  /** Questions already asked (placementQuestionKey). */
  used: ReadonlySet<string>;
  seed: number;
}

/** The typed word questions (meaning in, Hungarian word out, as the level exam builds a word_type item); `[]` if there are too few. */
export function buildTypingQuestions(input: BuildTypingInput): PlacementTypingQuestion[] {
  const { level, target, pool, used, seed } = input;
  const source = activeSourceFor(target);
  const built: PlacementTypingQuestion[] = [];
  for (const it of shuffleArray(pool.items, hashString(`pt:${seed}:${level}`))) {
    if (used.has(`w:${it.id}`)) continue;
    const prompt = wordIn(it, source) ?? '';
    const answer = wordIn(it, target) ?? '';
    if (!prompt.trim() || !answer.trim()) continue;
    built.push({ itemId: it.id, prompt, hint: it.hint, answer });
  }
  const ordered = [...built.filter((q) => ACCENTED.test(q.answer)), ...built.filter((q) => !ACCENTED.test(q.answer))];
  return ordered.length >= PLACEMENT_TYPING_COUNT ? ordered.slice(0, PLACEMENT_TYPING_COUNT) : [];
}

export function typingPassed(correct: number): boolean {
  return correct >= PLACEMENT_TYPING_PASS;
}

/** The suggested level: the placed one, or the one before it when a typing round ran and was not passed. */
export function suggestedLevel(levels: PcicLevel[], placed: PcicLevel, typing?: { correct: number; asked: number }): PcicLevel {
  if (!typing || typingPassed(typing.correct)) return placed;
  return levels[levels.indexOf(placed) - 1] ?? placed;
}
