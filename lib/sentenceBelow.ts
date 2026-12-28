// A learner who starts at A2 has few A1 words on their cards, and the A2 sentences are full of them ("Siempre pongo la mesa."): the
// growing sentence had nothing to ask. Whoever picks a level is taken to know the words of the levels below it, but only as long as
// their own words do not fill a round (lib/sentenceGrow.ts).

import type { PcicItem } from '@/data/pcic';
import type { ResolvedTense } from '@/lib/knownSentence';
import { GROW_WORDS, type GrowRound, type Vocabulary } from '@/lib/sentenceGrow';
import { sm2NewCard, type Sm2Card } from '@/lib/sm2';

/** The past tenses are A2 grammar: the B1 sentences use them, and whoever picks B1 is taken to know them, lesson done or not. */
export const tensesAt = (level: string, lessons: ReadonlySet<ResolvedTense>): ReadonlySet<ResolvedTense> =>
  level === 'B1' ? new Set<ResolvedTense>([...lessons, 'indefinido', 'imperfecto']) : lessons;

/** The vocabulary for the learner's cards; with the words of the levels `below` when a round of their own words stays short. */
export function vocabularyWithBelow(
  cards: readonly Sm2Card[],
  below: readonly PcicItem[],
  vocabOf: (cards: readonly Sm2Card[]) => Vocabulary,
  roundOf: (vocab: Vocabulary) => GrowRound | null,
): Vocabulary {
  const own = vocabOf(cards);
  if (below.length === 0 || (roundOf(own)?.words.length ?? 0) >= GROW_WORDS) return own;
  const started = new Set(cards.filter((c) => c.state !== 'new').map((c) => c.itemId));
  const assumed = below.filter((i) => !started.has(i.id)).map((i): Sm2Card => ({ ...sm2NewCard(i.id), state: 'review', reps: 1 }));
  return vocabOf([...cards, ...assumed]);
}
