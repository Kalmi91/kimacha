import type { QueuedSm2Card } from '@/lib/pcicSession';

/**
 * A new word the learner missed today and has not yet typed right (still in the learning state). `>=`: a session left
 * open past midnight keeps its day, a word missed in it after midnight carries the next one.
 */
const isMissedNewWord = (c: QueuedSm2Card, day: string): boolean => c.state === 'learning' && c.introducedAt !== null && c.introducedAt >= day;

/** A due review that was not answered in this round yet (a missed one is in the learning state). */
const isOpenReview = (c: QueuedSm2Card): boolean => c.state === 'review';

/**
 * Kálmán 2026-12-22: the order of the day's new words around a missed one. Queue-only, it never touches cards or their
 * scheduler state, and it is no setting.
 *
 * Once the due reviews are answered, every unseen word comes before a missed new word returns (five new words, four
 * missed in a row: the fifth is next), however long the answers took. The missed words wait at the end of the queue
 * with their timers and rotate there when no unseen word is left.
 *
 * While due reviews are left his 2026-12-18 rule stands (REVIEWS_BEFORE_NEW reviews, then one new word): a missed new
 * word returns among the reviews on its timer and the next new word waits for it. The reviews run out, so this cannot
 * bring the same word straight back again and again.
 *
 * `arrange` is the ordinary ordering of the rest (tired mode, mixNewCards). `keepFirst`: the card on screen stays first.
 */
export function orderNewWords(
  queue: QueuedSm2Card[],
  day: string,
  keepFirst: boolean,
  arrange: (queue: QueuedSm2Card[], keepFirst: boolean) => QueuedSm2Card[],
): QueuedSm2Card[] {
  const head = keepFirst ? queue.slice(0, 1) : [];
  const waiting = queue.slice(head.length).filter((c) => isMissedNewWord(c, day));
  const missed = waiting.length > 0 || head.some((c) => isMissedNewWord(c, day));
  if (!missed || !queue.some((c) => c.state === 'new')) return arrange(queue, keepFirst);
  if (queue.some(isOpenReview)) {
    const arranged = arrange(queue, keepFirst);
    const top = arranged.slice(0, head.length);
    const rest = arranged.slice(head.length);
    return [...top, ...rest.filter((c) => c.state !== 'new'), ...rest.filter((c) => c.state === 'new')];
  }
  // Set aside before arranging: mixNewCards would hold the unseen words behind a missed one.
  const rest = queue.slice(head.length).filter((c) => !isMissedNewWord(c, day));
  return [...head, ...arrange(rest, false), ...waiting];
}
