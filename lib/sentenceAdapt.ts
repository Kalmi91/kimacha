// How long the sentences of the growing-sentence and conversation modes are (Kálmán 2026-12-27: start with 2-3 words, go up to 5,
// a mistake never makes it harder, too easy makes it harder). One number per pair and level, kept between rounds: `len` = the length in words
// the learner is on, `streak` = right answers in a row (positive) or wrong ones (negative). Two right in a row = one word longer, two
// wrong in a row = one word shorter. Pure, plus the save.

import type { DB } from '@/lib/database';
import { loadResumeValue, saveResumeValue } from '@/lib/resumeStore';

export const MIN_WORDS = 2;
export const MAX_WORDS = 5;
/** So many answers of the same kind in a row move the length. */
export const STREAK = 2;

export interface Adapt {
  len: number;
  streak: number;
}

export const START: Adapt = { len: MIN_WORDS, streak: 0 };

export function adapt(state: Adapt, right: boolean): Adapt {
  const streak = right ? Math.max(0, state.streak) + 1 : Math.min(0, state.streak) - 1;
  if (streak >= STREAK) return { len: Math.min(MAX_WORDS, state.len + 1), streak: 0 };
  if (streak <= -STREAK) return { len: Math.max(MIN_WORDS, state.len - 1), streak: 0 };
  return { len: state.len, streak };
}

const keyOf = (scope: string): string => `sentences-length:${scope}`;

export function parseAdapt(raw: unknown): Adapt {
  const a = raw as Partial<Adapt> | null;
  if (typeof a !== 'object' || a === null || !Number.isInteger(a.len) || !Number.isInteger(a.streak)) return START;
  return { len: Math.min(MAX_WORDS, Math.max(MIN_WORDS, a.len as number)), streak: Math.min(STREAK - 1, Math.max(1 - STREAK, a.streak as number)) };
}

export const loadAdapt = async (db: DB, scope: string): Promise<Adapt> => parseAdapt(await loadResumeValue(db, keyOf(scope)));
export const saveAdapt = (db: DB, scope: string, state: Adapt): Promise<boolean> => saveResumeValue(db, keyOf(scope), state);
