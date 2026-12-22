// Per-level separation of PCIC progress. The level of an item is decided by
// `levelOfItem` (data/pcic.ts, based on the loaded corpus); an id that is not
// in the corpus belongs to no level.
// Pure functions, no I/O; the caller (app/(tabs)/index.tsx) supplies the cards.

import { levelOfItem, type PcicLevel } from '@/data/pcic';
import type { Sm2Card } from './sm2';

export function matchesLevel(itemId: string, level: PcicLevel): boolean {
  return levelOfItem(itemId) === level;
}

export function cardsForLevel(cards: Sm2Card[], level: PcicLevel): Sm2Card[] {
  return cards.filter((c) => matchesLevel(c.itemId, level));
}

interface PcicLevelProgress {
  introduced: number;
  total: number;
}

// "Introduced" = no longer in the 'new' state, or learned on an A1 beginner card (still 'new', but with introducedAt).
export function isIntroduced(card: Sm2Card): boolean {
  return card.state !== 'new' || !!card.introducedAt;
}

// The same count as the introducedCount of the done screen (PcicCardView), for the N / total row of the level picker sheet.
export function levelProgress(cards: Sm2Card[], level: PcicLevel, total: number): PcicLevelProgress {
  const introduced = cardsForLevel(cards, level).filter(isIntroduced).length;
  return { introduced, total };
}

// FB547: the done look (green row + check) of the level picker is decided per level: the level is started (at least
// one card that is not 'new') and nothing of it is due (a card missed earlier waits in today's queue with
// `due <= today`, so it counts as due). A never started level is not done.
export function levelDone(cards: Sm2Card[], level: PcicLevel, today: string): boolean {
  const started = cardsForLevel(cards, level).filter((c) => c.state !== 'new');
  return started.length > 0 && !started.some((c) => c.due <= today);
}
