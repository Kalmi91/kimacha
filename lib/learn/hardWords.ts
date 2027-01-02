import type { AnswerLogEntry } from '@/lib/answerLogFormat';
import type { QueuedSm2Card } from '@/lib/pcicSession';
import { EASY_BEFORE_HARD, easyBeforeHard } from '@/lib/practice/difficulty';
import type { Sm2Card } from '@/lib/sm2';

// The order of the due words (Kálmán 2027-01-02): about four easy ones, then a hard one. Queue-only: the same words are asked on the same
// day, no card and no due date changes. A new word is a hard one too, so the new words and the hard reviews take turns.

/** Where the learner is between two hard words. */
export interface WordPace {
  /** Easy words before a hard one (lib/practice/difficulty.ts). */
  gap: number;
  /** Easy words answered right since the last hard, new or missed one. */
  since: number;
  /** The last hard one was a new word: a hard review is next. */
  newLast: boolean;
}

export const START_PACE: WordPace = { gap: EASY_BEFORE_HARD, since: 0, newLast: false };

/** How likely the word goes wrong when it comes up again: its misses against its rounds, with a little of the average while it has few. */
export const missChance = (card: Sm2Card): number => (card.lapses + 0.6) / (Math.max(1, card.reps - card.lapses) + 3);
/** A word that hardly ever went wrong is not hard, however short the list is. */
const HARD_FROM = 0.2;

const isDueReview = (card: QueuedSm2Card, day: string): boolean => card.state === 'review' && card.introducedAt !== day && card.returnAt === undefined;

/** The hard ones of the due reviews: the part that goes wrong most, as many as there is room for with `gap` easy ones before each. */
export function hardWords(queue: readonly QueuedSm2Card[], day: string, gap: number): Set<string> {
  const due = queue.filter((c) => isDueReview(c, day));
  return new Set(due.filter((c) => missChance(c) >= HARD_FROM)
    .sort((a, b) => missChance(b) - missChance(a))
    .slice(0, Math.ceil(due.length / (gap + 1)))
    .map((c) => c.itemId));
}

/** The answers to a word's first question of a stretch: the repeats after a miss (the same word again within a day) are left out. */
export function firstAnswers(entries: readonly AnswerLogEntry[]): boolean[] {
  const missedAt = new Map<string, number>();
  const firsts: boolean[] = [];
  for (const { itemId, at, knew } of entries) {
    const missed = missedAt.get(itemId);
    if (missed === undefined || at - missed > 12 * 3_600_000) firsts.push(knew);
    if (!knew) missedAt.set(itemId, at);
  }
  return firsts;
}

export const gapFromLog = (entries: readonly AnswerLogEntry[]): number => easyBeforeHard(firstAnswers(entries));

/** The pace after the word on screen was answered; `queue` is the one it was asked from. */
export function paceAfter(pace: WordPace, queue: readonly QueuedSm2Card[], card: QueuedSm2Card, knew: boolean, day: string): WordPace {
  if (card.state === 'new') return { ...pace, since: 0, newLast: true };
  if (hardWords(queue, day, pace.gap).has(card.itemId)) return { ...pace, since: 0, newLast: false };
  return { ...pace, since: knew ? pace.since + 1 : 0 };
}

/**
 * The due reviews in the places they have in the queue, easy and hard ones spread out. `newGap`: so many reviews come before a new word
 * (REVIEWS_BEFORE_NEW); then the new word that has its turn among the reviews moves too. With 1 (the switch is off) it stays where it is.
 * Missed words keep their place, and so does the first card with `keepFirst`.
 */
export function orderByDifficulty(queue: QueuedSm2Card[], day: string, pace: WordPace, newGap: number, keepFirst: boolean): QueuedSm2Card[] {
  const hard = hardWords(queue, day, pace.gap);
  const firstNew = queue.findIndex((c) => c.state === 'new');
  const lastReview = queue.reduce((last, c, i) => (isDueReview(c, day) ? i : last), -1);
  const turnOfNew = newGap > 1 && firstNew >= 0 && firstNew < lastReview && !(keepFirst && firstNew === 0);
  if (hard.size === 0 && !turnOfNew) return queue;

  const from = keepFirst ? 1 : 0;
  const moves = (c: QueuedSm2Card, i: number) => i >= from && (isDueReview(c, day) || (turnOfNew && i === firstNew));
  const moving = queue.filter(moves);
  const fresh = moving.filter((c) => c.state === 'new');
  const hards = moving.filter((c) => hard.has(c.itemId));
  const easy = moving.filter((c) => c.state !== 'new' && !hard.has(c.itemId));
  // Someone who gets nearly everything right meets the new words sooner as well.
  const beforeNew = pace.gap < EASY_BEFORE_HARD ? pace.gap : newGap;
  let { since, newLast } = pace;
  if (keepFirst && queue.length > 0) ({ since, newLast } = paceAfter(pace, queue, queue[0], true, day));

  const pick = (): QueuedSm2Card => {
    const newTurn = fresh.length > 0 && (!newLast || hards.length === 0);
    const wait = newTurn ? beforeNew : pace.gap;
    if (easy.length > 0 && (since < wait || (fresh.length === 0 && hards.length === 0))) {
      since += 1;
      return easy.shift()!;
    }
    since = 0;
    newLast = newTurn || hards.length === 0;
    return newLast ? fresh.shift()! : hards.shift()!;
  };
  return queue.map((c, i) => (moves(c, i) ? pick() : c));
}
