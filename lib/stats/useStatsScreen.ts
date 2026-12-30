import { useCallback, useState } from 'react';
import { getDb } from '@/lib/database';
import { useLearner } from '@/lib/learner';
import {
  weeklyGoalProgress,
  DEFAULT_WEEKLY_GOAL_MINUTES,
  localDateString,
  type UsageStats,
} from '@/lib/usageStats';
import { buildSchedulePreview, type SchedulePreview } from '@/lib/schedulePreview';
import type { PcicTarget } from '@/data/pcic';
import { cardsForLevel } from '@/lib/pcicLevels';
import { countKnown, countGraduated } from '@/lib/pcicStats';
import { countDoneToday } from '@/lib/pcicSession';
import type { ProgressLevel } from '@/lib/progressLevel';
import { readProgressLevel } from '@/lib/progressLevelDb';
import { chartDays } from '@/lib/stats/weekChart';
import type { SectionDay } from '@/lib/usageSections';
import { loadSectionDays } from '@/lib/usageSectionsDb';
import { useScreenLoad } from '@/lib/useScreenLoad';

const EMPTY_SCHEDULE: SchedulePreview = { dueNow: 0, buckets: [], scheduled: 0, nextDue: null };

const EMPTY_STATS: UsageStats = {
  today: 0,
  thisWeek: 0,
  allTimeTotal: 0,
  last7Days: [],
  last30Days: [],
  bestDay: null,
  daysActive: 0,
};

// The Stats tab's state and its focus-time load. The screen (app/(tabs)/stats.tsx) renders it.

export function useStatsScreen() {
  const [usage, setUsage] = useState<UsageStats>(EMPTY_STATS);
  // "known" = interval >= 21 days, globally (the 4
  // PCIC levels combined); "graduated" = got past the learning steps
  // (state 'review'), even below the threshold (lib/pcicStats.ts).
  const [known, setKnown] = useState(0);
  const [graduated, setGraduated] = useState(0);
  const [reviewsToday, setReviewsToday] = useState(0);
  const [weeklyGoal, setWeeklyGoal] = useState(DEFAULT_WEEKLY_GOAL_MINUTES);
  const [schedule, setSchedule] = useState<SchedulePreview>(EMPTY_SCHEDULE);
  const [targetLang, setTargetLang] = useState<PcicTarget>('es');
  const [sourceLang, setSourceLang] = useState('en');
  // The learner's level A1-C1 (lib/progressLevel.ts); read only while the card is shown.
  const [progressLevel, setProgressLevel] = useState<ProgressLevel | null>(null);
  const [sectionDays, setSectionDays] = useState<SectionDay[]>([]);

  const { refresh } = useLearner();

  // Refresh every time the tab gains focus so numbers stay current across app-wide activity.
  const load = useCallback(() => {
    const db = getDb();
    return Promise.all([
      db.getUsageStats().then(setUsage),
      loadSectionDays(7).then(setSectionDays),
      db.getWeeklyGoalMinutes().then(setWeeklyGoal),
      refresh(['direction']).then(ob => {
        setTargetLang(ob.target);
        setSourceLang(ob.source ?? 'en');
        // only the Spanish course has a level card
        return readProgressLevel(db, ob.target).then(setProgressLevel);
      }),
      // All PCIC computation comes from a single getPcicCards()
      // call (as on the PCIC tab); the filtering/aggregation is in pure functions.
      refresh(['level']).then(async ({ level: lvl }) => {
        const cards = await db.getPcicCards();
        const today = localDateString();
        setReviewsToday(countDoneToday(cards, today));
        setKnown(countKnown(cards));
        setGraduated(countGraduated(cards));
        const selCards = cardsForLevel(cards, lvl);
        // Pattern for PCIC dates: completes the bare 'YYYY-MM-DD' due to local midnight,
        // otherwise `new Date('YYYY-MM-DD')` parses UTC midnight and in a zone with a
        // negative UTC offset (e.g. CDMX) it would slip a day earlier.
        const dueDates = selCards.filter(c => c.due).map(c => `${c.due}T00:00:00`);
        setSchedule(buildSchedulePreview(dueDates, new Date()));
      }),
    ]);
  }, [refresh]);
  useScreenLoad(load);

  const week = chartDays(usage.last7Days, sectionDays, targetLang);
  const goal = weeklyGoalProgress(usage.thisWeek, weeklyGoal);

  return {
    usage,
    known,
    graduated,
    reviewsToday,
    weeklyGoal,
    schedule,
    targetLang,
    sourceLang,
    progressLevel,
    week,
    goal,
  };
}
