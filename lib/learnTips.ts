// Three one-time tips on the Words (learn) screen: for Hungarian learners how the first card works and what a wrong
// answer means, for every learned language where the level can be changed. Each flag is set the moment its tip opens, so a tip never shows twice, even after a crash.
// "No more tips" sets one more flag that blocks all of them. A tip that cannot open (another tip or the accent popup is
// open) keeps its flag unset and comes at the next chance.
import { useSyncExternalStore } from 'react';
import { isHuAccentIntroOpen } from '@/lib/huAccentIntro';
import { setLearnTipOpen } from '@/lib/learnTipOpen';
import { isFlagSet, setFlag } from '@/lib/onceFlag';

export type LearnTipId = 'firstCard' | 'afterWrong' | 'levelChip';

export const LEARN_TIP_KEYS: Record<LearnTipId, string> = {
  firstCard: 'kimacha.tip.firstCard',
  afterWrong: 'kimacha.tip.afterWrong',
  levelChip: 'kimacha.tip.levelChip',
};
/** Graded cards in a session before the level tip may open. */
export const LEVEL_TIP_AFTER = 3;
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
