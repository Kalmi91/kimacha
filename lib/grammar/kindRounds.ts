// The practice rounds of a Spanish lesson: a button of a bigger pool does not play the whole pool every time, it plays a
// part of it, the least practised items first. With a pool of 12 a round has 6 items, so the next start of the same button
// brings the other 6. `seen` (item id -> how often it was in a finished round) is the game_progress row
// `${topicId}:${kind}:seen` (lib/grammar/useGrammarTopic.ts).

import type { GrammarKind } from '@/lib/games/content';
import { shuffleArray } from '@/lib/shuffle';
import { TRANSFORM_ROUND_SIZE } from './transformRounds';

/** At most this many items in a round. */
export const KIND_ROUND_MAX = 10;
/** A pool up to this size is played whole: half of it would be too short a round. */
const WHOLE_POOL_MAX = 7;
/** The kinds that are played in parts (the match is one card, the article set has its own draw, the two lessons with sentence writing keep their whole set). */
const ROUND_KINDS: readonly GrammarKind[] = ['choice', 'form', 'why', 'transform', 'opencloze', 'fix', 'bank', 'order'];

export const kindSeenKey = (topicId: string, kind: GrammarKind) => `${topicId}:${kind}:seen`;

/** The number of items of one round of the kind. Only Spanish lessons are cut; elsewhere only the rewrite rounds are (as before). */
export function kindRoundSize(kind: GrammarKind, pool: number, learnedLang: string): number {
  if (kind === 'transform' && pool > TRANSFORM_ROUND_SIZE) return TRANSFORM_ROUND_SIZE;
  if (learnedLang !== 'es' || !ROUND_KINDS.includes(kind) || pool <= WHOLE_POOL_MAX) return pool;
  return Math.min(KIND_ROUND_MAX, Math.ceil(pool / 2));
}

/** `size` items, the least practised first (a seeded random order among equals), in a seeded random order. */
export function pickKindRound<T extends { item: { id: string } }>(pool: readonly T[], seen: Record<string, number>, size: number, seed: number): T[] {
  if (pool.length <= size) return [...pool];
  const bySeen = shuffleArray([...pool], seed).sort((a, b) => (seen[a.item.id] ?? 0) - (seen[b.item.id] ?? 0));
  return shuffleArray(bySeen.slice(0, size), seed + 1);
}
