// The round a kind button plays on a first start with the clock fixed at `now` (nothing practised yet): the same draw as GrammarDrill.
import type { GrammarKind } from '@/lib/games/content';
import { buildGrammarRound, type GrammarRoundItem } from '@/lib/games/grammarChoice';
import { kindRoundSize, pickKindRound } from '@/lib/grammar/kindRounds';
import { hashString } from '@/lib/shuffle';

type Lesson = Parameters<typeof buildGrammarRound>[0];

export function kindRound<T extends GrammarRoundItem>(lesson: Lesson, kind: GrammarKind, now: number, isKind: (r: GrammarRoundItem) => r is T): T[];
export function kindRound(lesson: Lesson, kind: GrammarKind, now: number, isKind: (r: GrammarRoundItem) => boolean): GrammarRoundItem[];
export function kindRound(lesson: Lesson, kind: GrammarKind, now: number, isKind: (r: GrammarRoundItem) => boolean): GrammarRoundItem[] {
  const seed = hashString(`${lesson.topic}:${now}`);
  const pool = buildGrammarRound(lesson, seed).filter(isKind);
  return pickKindRound(pool, {}, kindRoundSize(kind, pool.length, 'es'), seed);
}
