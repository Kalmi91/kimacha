// The exam of the level button (Progress tab): the learner may know the level from elsewhere, so it asks from every word and every
// grammar topic of the level, not only from what was learned in the app (lib/exam/builder.ts takes both as "learned").
import { PCIC_LEVELS, pcicItemsForLevel, type PcicLevel } from '@/data/pcic';
import { syllabusForLevel } from '@/lib/grammar/syllabus';
import { sm2NewCard, type Sm2Card } from '@/lib/sm2';

const levelsUpTo = (level: PcicLevel): PcicLevel[] => PCIC_LEVELS.slice(0, PCIC_LEVELS.indexOf(level) + 1);

/** A learned card for every word up to the level. Only for building the exam, never saved. */
export const wholeLevelCards = (level: PcicLevel): Sm2Card[] =>
  levelsUpTo(level).flatMap((l) => pcicItemsForLevel(l).map((item): Sm2Card => ({ ...sm2NewCard(item.id), state: 'review' })));

/** Every grammar topic up to the level. */
export const topicsUpTo = (level: PcicLevel, lang: string): string[] => levelsUpTo(level).flatMap((l) => syllabusForLevel(l, lang).map((topic) => topic.id));
