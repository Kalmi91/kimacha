// How hard the next task is (Kálmán 2027-01-02): about four easy ones, then a hard one, and the number of easy ones follows the learner's
// own answers. Used by the words (lib/learn/hardWords.ts), the sentences (lib/sentenceStream.ts) and the grammar rounds
// (lib/grammar/kindRounds.ts). Pure.

/** So many easy tasks before a hard one while the learner's own answers say nothing else yet. */
export const EASY_BEFORE_HARD = 4;
/** So many of the last first answers decide, and with fewer than MIN_FIRSTS of them nothing is changed. */
export const FIRSTS_WINDOW = 30;
const MIN_FIRSTS = 10;

/** How many easy tasks come before a hard one: about 80% right keeps four, more right answers bring the hard one sooner, fewer later. */
export function easyBeforeHard(firsts: readonly boolean[]): number {
  const last = firsts.slice(-FIRSTS_WINDOW);
  if (last.length < MIN_FIRSTS) return EASY_BEFORE_HARD;
  const right = last.filter(Boolean).length / last.length;
  if (right > 0.92) return 2;
  if (right > 0.86) return 3;
  if (right >= 0.74) return EASY_BEFORE_HARD;
  return right >= 0.64 ? 5 : 6;
}

/**
 * The list with its hard tasks spread out: `gap` easy ones before each, or fewer when there are not enough easy ones, so that the hard ones
 * do not pile up at the end. Both groups keep their own order.
 */
export function spreadHard<T>(list: readonly T[], isHard: (one: T) => boolean, gap: number = EASY_BEFORE_HARD): T[] {
  const hard = list.filter(isHard);
  const easy = list.filter((one) => !isHard(one));
  if (hard.length === 0 || easy.length === 0) return [...list];
  const out: T[] = [];
  const step = Math.min(gap, easy.length / hard.length);
  let given = 0;
  hard.forEach((one, i) => {
    const until = Math.round((i + 1) * step);
    out.push(...easy.slice(given, until), one);
    given = until;
  });
  return [...out, ...easy.slice(given)];
}
