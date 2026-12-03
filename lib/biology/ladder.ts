// The Biología deck's session logic, pure (no UI, no DB): which words a round holds and how a right or wrong answer
// moves the queue. A new word climbs three rungs right after each other (1 pick the meaning, 2 type Hungarian,
// 3 type Spanish); a wrong answer brings the same rung back later in the round, so a word cannot finish before every
// rung is right. After rung 3 it enters spaced review (SM-2, lib/sm2.ts), where a card is rung 3 only.

import type { Sm2Grade } from '../sm2';
import type { BioProgress, BioQueueItem, BioStep, BioWord } from './types';

export const NEW_WORDS_PER_ROUND = 10;
/** A wrong rung comes back after this many other items (or at the end if the queue is shorter). */
export const RETRY_GAP = 3;

/**
 * The round: the reviews due today, then the words already on the ladder (resumed at their rung), then new words in
 * data order (eco first) up to `newLimit` words on the ladder in total.
 */
export function buildRound(
  words: BioWord[],
  progress: Map<string, BioProgress>,
  today: string,
  newLimit: number = NEW_WORDS_PER_ROUND
): BioQueueItem[] {
  const due: BioQueueItem[] = [];
  const resumed: BioQueueItem[] = [];
  const fresh: BioWord[] = [];
  for (const w of words) {
    const p = progress.get(w.id);
    if (!p) fresh.push(w);
    else if (p.card) {
      if (p.card.due <= today) due.push({ id: w.id, step: 3, review: true });
    } else resumed.push({ id: w.id, step: p.step, review: false });
  }
  const room = Math.max(0, newLimit - resumed.length);
  const added: BioQueueItem[] = fresh.slice(0, room).map((w) => ({ id: w.id, step: 1, review: false }));
  return [...due, ...resumed, ...added];
}

/** What the screen has to persist after an answer. */
export type BioEffect =
  | { kind: 'none' }
  /** The word moved to a higher rung (saved so leaving and re-entering keeps it). */
  | { kind: 'advance'; id: string; step: BioStep }
  /** Rung 3 right: the word leaves the ladder and gets its first review card (grade 'good'). */
  | { kind: 'graduate'; id: string }
  /** A review card was graded (first try wrong = 'again', then right = 'good'). */
  | { kind: 'grade'; id: string; grade: Sm2Grade };

export interface AnswerResult {
  queue: BioQueueItem[];
  effect: BioEffect;
}

/** Applies one answer to the head of the queue. An empty queue is returned unchanged. */
export function answerHead(queue: BioQueueItem[], correct: boolean): AnswerResult {
  const [head, ...rest] = queue;
  if (!head) return { queue, effect: { kind: 'none' } };

  if (head.review) {
    if (correct) return { queue: rest, effect: { kind: 'grade', id: head.id, grade: 'good' } };
    // the first miss is graded 'again' once; a repeated miss of the same card changes nothing more
    const requeued = [...rest];
    requeued.splice(Math.min(RETRY_GAP, requeued.length), 0, { ...head, missed: true });
    return { queue: requeued, effect: head.missed ? { kind: 'none' } : { kind: 'grade', id: head.id, grade: 'again' } };
  }

  if (correct) {
    if (head.step === 3) return { queue: rest, effect: { kind: 'graduate', id: head.id } };
    const step = (head.step + 1) as BioStep;
    // the next rung of the same word comes right after
    return { queue: [{ ...head, step }, ...rest], effect: { kind: 'advance', id: head.id, step } };
  }

  const requeued = [...rest];
  requeued.splice(Math.min(RETRY_GAP, requeued.length), 0, head);
  return { queue: requeued, effect: { kind: 'none' } };
}
