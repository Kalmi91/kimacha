// The DB reader of lib/progressLevel.ts: one read of the SRS cards and the grammar rows, then the
// pure computation. It works on the DB interface, so the native (database.ts) and the web
// (database.web.ts) implementation share it.
//
// "Learned word" = the definition of the Stats tab's "Words known" card (countLearned,
// lib/pcicStats.ts): a card past the learning steps (state 'review') or marked known by hand. The
// words of a level are the data/words-open cards (pcicItemsForLevel, the o<order> id space).
// "Done topic" = the done flag of the Course tab (doneGrammarTopicProgress, lib/grammar/syllabus.ts):
// a finished row for every task kind of the lesson; the optional lesson test is not part of it.

import { pcicItemsForLevel, type PcicLevel, type PcicTarget } from '@/data/pcic';
import { doneGrammarTopicProgress, GRAMMAR_PROGRESS_KEY, syllabusForLevel } from '@/lib/grammar/syllabus';
import type { DB } from '@/lib/dbTypes';
import { cardsForLevel, isIntroduced } from '@/lib/pcicLevels';
import { countLearned } from '@/lib/pcicStats';
import { computeProgressLevel, levelBeforeExams, PROGRESS_LEVELS, type LevelCounts, type ProgressLevel } from '@/lib/progressLevel';

type ProgressStore = Pick<DB, 'getPcicCards' | 'getGameProgress' | 'setGameProgress' | 'getExamResults'>;

// The level of the rule before the exams counted, written once at the first read with the new rule (null too), so that nobody loses one.
export const KEPT_LEVEL_KEY = 'app:level-kept';
async function keptLevel(store: ProgressStore, counts: LevelCounts[]): Promise<PcicLevel | null> {
  const row = (await store.getGameProgress(KEPT_LEVEL_KEY)).find((r) => r.itemId === 'es');
  if (row) return PROGRESS_LEVELS.find((l) => l === row.data) ?? null;
  const level = levelBeforeExams(counts);
  await store.setGameProgress(KEPT_LEVEL_KEY, 'es', 'saved', level);
  return level;
}

/**
 * The learner's level. Only the Spanish course (target 'es') has levels: the English
 * direction (es→en) has no words-open vocabulary, and its grammar does not count; null there.
 */
export async function readProgressLevel(store: ProgressStore, target: PcicTarget): Promise<ProgressLevel | null> {
  if (target !== 'es') return null;
  const [cards, rows, exams] = await Promise.all([store.getPcicCards(), store.getGameProgress(GRAMMAR_PROGRESS_KEY), store.getExamResults()]);
  const doneTopics = doneGrammarTopicProgress('es', rows);
  const counts: LevelCounts[] = PROGRESS_LEVELS.map((level) => {
    const topics = syllabusForLevel(level, 'es');
    const own = cardsForLevel(cards, level);
    const wordsKnown = countLearned(own);
    const wordsMet = own.filter((c) => c.known || isIntroduced(c)).length - wordsKnown;
    return {
      level,
      wordsKnown,
      ...(wordsMet > 0 ? { wordsMet } : null),
      wordsTotal: pcicItemsForLevel(level).length,
      grammarDone: topics.filter((topic) => doneTopics.has(topic.id)).length,
      grammarTotal: topics.length,
      ...(exams[level]?.passed ? { examPassed: true } : null),
    };
  });
  return computeProgressLevel(counts, await keptLevel(store, counts));
}
