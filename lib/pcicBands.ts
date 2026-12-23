// The two parts of the Hungarian A1 deck (Kálmán 2026-12-22): an easy A1 (dictionary forms of the words a beginner needs
// first, about as many as the Spanish A1) and "A1+" (conjugated and suffixed forms, rarer words, word pairs, sentences).
// Both are the level A1 everywhere else (card ids, saved progress, exam, German deck), so splitting them loses nothing: a band
// only decides which new words come first, and how the level pickers show the level. The easy ids, in teaching order, are
// data/words/hu/a1-easy.json; every other card of the level is A1+. No other deck is split.

import huA1Easy from '@/data/words/hu/a1-easy.json';
import type { PcicLevel } from '@/data/pcic';
import type { DB } from '@/lib/database';
import { isIntroduced } from '@/lib/pcicLevels';
import { loadResumeValue, saveResumeValue } from '@/lib/resumeStore';
import type { Sm2Card } from '@/lib/sm2';

export type PcicBand = 'easy' | 'plus';

export interface BandIds {
  easy: string[];
  plus: string[];
}

const EASY: ReadonlySet<string> = new Set((huA1Easy as number[]).map((id) => `h${id}`));

/** The two parts of a level's card ids, or null when the level is not split. */
export function splitBands(ids: readonly string[]): BandIds | null {
  const easy = ids.filter((id) => EASY.has(id));
  if (easy.length === 0 || easy.length === ids.length) return null;
  return { easy, plus: ids.filter((id) => !EASY.has(id)) };
}

/** The level as the learner sees it: "A1", and "A1+" for its harder part. */
export function levelName(level: PcicLevel, band?: PcicBand | null): string {
  return band === 'plus' ? `${level}+` : level;
}

/** The order in which new words come: the chosen part first, then the other one, so a finished part goes on into the next. */
export function bandOrder(ids: string[], band: PcicBand | null): string[] {
  const bands = band === null ? null : splitBands(ids);
  if (!bands) return ids;
  return band === 'plus' ? [...bands.plus, ...bands.easy] : [...bands.easy, ...bands.plus];
}

/** The part the learner is on: the chosen one; the easy part gives way to A1+ once all its words are introduced. Null when the level is not split. */
export function activeBand(ids: readonly string[], chosen: PcicBand | null, cards: readonly Sm2Card[]): PcicBand | null {
  const bands = splitBands(ids);
  if (!bands) return null;
  if (chosen === 'plus') return 'plus';
  const introduced = new Set(cards.filter(isIntroduced).map((c) => c.itemId));
  return bands.easy.every((id) => introduced.has(id)) ? 'plus' : 'easy';
}

const bandKey = (level: PcicLevel) => `level-band:${level}`;

/** The part chosen in a level picker (per language pair, like every resume value); easy until the learner picks A1+. */
export async function loadBand(db: DB, level: PcicLevel): Promise<PcicBand> {
  return (await loadResumeValue(db, bandKey(level))) === 'plus' ? 'plus' : 'easy';
}

export async function saveBand(db: DB, level: PcicLevel, band: PcicBand): Promise<void> {
  await saveResumeValue(db, bandKey(level), band);
}
