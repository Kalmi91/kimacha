import type { Sm2Card } from './sm2';

/**
 * The LEARNED words of the level card: those past the learning steps (state 'review'), and those the
 * learner marked as known ("Don't learn this"). A pure function over the already loaded cards.
 */
export function countLearned(cards: Sm2Card[]): number {
  return cards.filter((c) => c.known || c.state === 'review').length;
}
