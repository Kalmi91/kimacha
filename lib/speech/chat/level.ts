import type { PcicLevel } from '@/data/pcic';

// Is her message too hard for the level? Only what can be counted: sentences, words in a sentence, the one question.
export const MAX_SENTENCES = 3;
export const MAX_WORDS: Record<PcicLevel, number> = { A1: 8, A2: 12, B1: 16, B2: 22, C1: 22 };

export function tooHard(say: string, level: PcicLevel): string[] {
  const reasons: string[] = [];
  const sentences = say.split(/[.!?…]+/).map((s) => s.match(/[0-9A-Za-zÀ-ɏ]+/g)?.length ?? 0).filter((n) => n > 0);
  if (sentences.length > MAX_SENTENCES) reasons.push(`more than ${MAX_SENTENCES} sentences`);
  if (sentences.some((n) => n > MAX_WORDS[level])) reasons.push(`a sentence has more than ${MAX_WORDS[level]} words`);
  if (say.split('?').length - 1 !== 1) reasons.push('there must be exactly one question');
  return reasons;
}
