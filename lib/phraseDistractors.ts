// The wrong options of a set phrase card ("al rato") in the choice tasks: other set phrases, or short adverbs when
// there are too few of them. Never a sentence.

import { PCIC_LEVELS, levelOfItem, pcicItemsForLevel, type PcicItem } from '@/data/pcic';

/** Fewer other phrases than this and the adverbs take over. */
const MIN_PHRASES = 3;

/** `phrases`: the candidates at or below the card's level; `adverbs`: those of its level. */
export function phraseDistractorPool(own: PcicItem, phrases: PcicItem[], adverbs: PcicItem[]): PcicItem[] {
  const usable = (i: PcicItem) => i.id !== own.id && i.kind !== 'sentence';
  const others = phrases.filter((i) => usable(i) && i.pos === 'phrase');
  if (others.length >= MIN_PHRASES) return others;
  return adverbs.filter((i) => usable(i) && i.pos === 'adv' && !/\s/.test(i.es.trim()));
}

/** The pool of a phrase card of the Spanish course (words-open, id o<order>); null for every other card. */
export function phraseDistractorsOf(own: PcicItem): PcicItem[] | null {
  if (own.pos !== 'phrase' || !own.id.startsWith('o')) return null;
  const level = levelOfItem(own.id);
  if (!level) return null;
  const upTo = PCIC_LEVELS.slice(0, PCIC_LEVELS.indexOf(level) + 1).flatMap((l) => pcicItemsForLevel(l));
  return phraseDistractorPool(own, upTo, pcicItemsForLevel(level));
}
