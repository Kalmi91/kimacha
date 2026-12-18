// Four one-time tips on the Words (learn) screen: for Hungarian learners how the first card works, what a wrong
// answer means and (after the 10th learned A1 word) where the pronunciation ABC lesson is, for every learned language where the level can be changed. Each flag is set the moment its tip opens, so a tip never shows twice, even after a crash.
// "No more tips" sets one more flag that blocks all of them. A tip that cannot open (another tip or the accent popup is
// open) keeps its flag unset and comes at the next chance.
import { useSyncExternalStore } from 'react';
import { isHuAccentIntroOpen } from '@/lib/huAccentIntro';
import { setLearnTipOpen } from '@/lib/learnTipOpen';
import { isFlagSet, setFlag } from '@/lib/onceFlag';

export type LearnTipId = 'firstCard' | 'afterWrong' | 'levelChip' | 'abc';

export const LEARN_TIP_KEYS: Record<LearnTipId, string> = {
  firstCard: 'kimacha.tip.firstCard',
  afterWrong: 'kimacha.tip.afterWrong',
  levelChip: 'kimacha.tip.levelChip',
  abc: 'kimacha.tip.abc',
};
/** Graded cards in a session before the level tip may open. */
export const LEVEL_TIP_AFTER = 3;
/** Learned A1 words before the pronunciation ABC tip may open. */
export const ABC_TIP_AFTER = 10;
export const LEARN_TIPS_OFF_KEY = 'kimacha.tipsOff';

let open: LearnTipId | null = null;
const listeners = new Set<() => void>();

const subscribe = (cb: () => void) => {
  listeners.add(cb);
  return () => {
    listeners.delete(cb);
  };
};

function emit(): void {
  setLearnTipOpen(open !== null);
  for (const cb of [...listeners]) cb();
}

function note(id: LearnTipId): void {
  if (open || isHuAccentIntroOpen()) return;
  if (isFlagSet(LEARN_TIPS_OFF_KEY) || isFlagSet(LEARN_TIP_KEYS[id])) return;
  setFlag(LEARN_TIP_KEYS[id]);
  open = id;
  emit();
}

/** The first card of a Hungarian learn session is on screen: open the "how it works" tip, once per user. */
export function noteFirstCard(): void {
  note('firstCard');
}

/** A Hungarian answer was graded wrong, or revealed with an empty field: open the "what now?" tip, once per user. */
export function noteWrongAnswer(): void {
  note('afterWrong');
}

/** A few cards into a session: open the "where to change the level" tip, once per user, for every learned language. */
export function noteLevelChip(): void {
  note('levelChip');
}

/** Hungarian learner at A1 with `learnedA1` learned words: from the 10th on, open the "pronunciation ABC" tip, once per user. */
export function noteAbcTip(learnedA1: number): void {
  if (learnedA1 >= ABC_TIP_AFTER) note('abc');
}

export function closeLearnTip(): void {
  if (!open) return;
  open = null;
  emit();
}

/** "No more tips": blocks all tips for good and closes the open one. */
export function turnOffLearnTips(): void {
  setFlag(LEARN_TIPS_OFF_KEY);
  closeLearnTip();
}

export function useLearnTip(): LearnTipId | null {
  return useSyncExternalStore(subscribe, () => open, () => null);
}

/** Test helper: close the tip without touching the stored flags. */
export function resetLearnTipsForTests(): void {
  open = null;
  setLearnTipOpen(false);
  listeners.clear();
}
