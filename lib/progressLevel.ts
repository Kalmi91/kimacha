// The learner's level A1-C1 (HAROM-JATEK.md 4.3, decision 2026-10-12), shown on the Stats tab.
// A level is cleared when 80% of its words are learned AND 80% of its grammar topics are done AND its
// level exam is passed (decision 2026-12-30); XP plays no part. A level reached under the rule before that (80% words + every topic,
// no exam) is kept (`kept`, lib/progressLevelDb.ts). The levels build on each other: the learner's level is the highest one
// up to which every lower level is cleared too (no skipping); if not even A1 is cleared, the
// level is null ("heading for A1"). C2 is never offered (the ceiling is C1).
//
// Not the unlock rule of the level picker's exam row (lib/exam/unlock.ts: 80% words + ONE finished lesson).
// Pure function, no I/O; the DB reader is lib/progressLevelDb.ts.

import type { PcicLevel } from '@/data/pcic';

/** The levels in ascending order; C1 is the ceiling. */
export const PROGRESS_LEVELS: readonly PcicLevel[] = ['A1', 'A2', 'B1', 'B2', 'C1'];

/** Percent of a level's words that must be learned, and of its grammar topics that must be done. */
export const LEVEL_PCT = 80;

/** What is counted for one level. */
export interface LevelCounts {
  level: PcicLevel;
  /** Learned words of the level. */
  wordsKnown: number;
  /** Words met but not learned yet (seen on a beginner card, or still in the learning steps). */
  wordsMet?: number;
  /** All words of the level. */
  wordsTotal: number;
  /** Done grammar topics of the level. */
  grammarDone: number;
  /** All grammar topics of the level. */
  grammarTotal: number;
  /** The level exam has been passed once. */
  examPassed?: boolean;
}

/** The progress toward one (not yet cleared) level. */
export interface NextLevelProgress extends LevelCounts {
  /** Learned words needed (80% of wordsTotal, rounded up). */
  wordsNeeded: number;
  /** Done grammar topics needed (80% of grammarTotal, rounded up). */
  grammarNeeded: number;
}

export interface ProgressLevel {
  /** The highest cleared level, or null if not even A1 is cleared. */
  level: PcicLevel | null;
  /** The first level that is not cleared yet; null once C1 is cleared. */
  next: NextLevelProgress | null;
}

/** Words or grammar topics needed at a level: 80% of the total, rounded up. */
export function neededFor(total: number): number {
  return Math.ceil((total * LEVEL_PCT) / 100);
}

/**
 * Whether the level is cleared. A side with no content (0 words or 0 grammar topics) cannot be
 * satisfied, so an empty or not yet loaded level never counts as cleared.
 */
export function isLevelCleared(c: LevelCounts): boolean {
  if (c.wordsTotal <= 0 || c.grammarTotal <= 0) return false;
  return !!c.examPassed && c.wordsKnown >= neededFor(c.wordsTotal) && c.grammarDone >= neededFor(c.grammarTotal);
}

/** The level under the rule before 2026-12-30: 80% of the words and every grammar topic, no exam. */
export function levelBeforeExams(input: readonly LevelCounts[]): PcicLevel | null {
  const cleared = (c?: LevelCounts) => !!c && c.wordsTotal > 0 && c.grammarTotal > 0 && c.wordsKnown >= neededFor(c.wordsTotal) && c.grammarDone >= c.grammarTotal;
  const open = PROGRESS_LEVELS.findIndex((l) => !cleared(input.find((c) => c.level === l)));
  return (open < 0 ? PROGRESS_LEVELS[PROGRESS_LEVELS.length - 1] : PROGRESS_LEVELS[open - 1]) ?? null;
}

/**
 * `input`: the counts per level, in any order (a level missing from it counts as all zero,
 * i.e. not cleared). `kept`: a level the learner already had; it and those below it stay cleared.
 */
export function computeProgressLevel(input: readonly LevelCounts[], kept: PcicLevel | null = null): ProgressLevel {
  const byLevel = new Map(input.map((c) => [c.level, c]));
  let level: PcicLevel | null = null;
  for (const l of PROGRESS_LEVELS) {
    const counts = byLevel.get(l) ?? { level: l, wordsKnown: 0, wordsTotal: 0, grammarDone: 0, grammarTotal: 0 };
    if (isLevelCleared(counts) || (kept && PROGRESS_LEVELS.indexOf(l) <= PROGRESS_LEVELS.indexOf(kept))) {
      level = l;
      continue;
    }
    return { level, next: { ...counts, wordsNeeded: neededFor(counts.wordsTotal), grammarNeeded: neededFor(counts.grammarTotal) } };
  }
  return { level, next: null };
}
