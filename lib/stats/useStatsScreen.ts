import { useCallback, useState } from 'react';
import { getDb } from '@/lib/database';
import { useLearner } from '@/lib/learner';
import {
  weeklyGoalProgress,
  DEFAULT_WEEKLY_GOAL_MINUTES,
  type UsageStats,
} from '@/lib/usageStats';
import type { PcicTarget } from '@/data/pcic';
import type { ProgressLevel } from '@/lib/progressLevel';
import { readProgressLevel } from '@/lib/progressLevelDb';
import { chartDays } from '@/lib/stats/weekChart';
import type { SectionDay } from '@/lib/usageSections';
import { loadSectionDays } from '@/lib/usageSectionsDb';
import { useScreenLoad } from '@/lib/useScreenLoad';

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
  const [weeklyGoal, setWeeklyGoal] = useState(DEFAULT_WEEKLY_GOAL_MINUTES);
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
    ]);
  }, [refresh]);
  useScreenLoad(load);

  const week = chartDays(usage.last7Days, sectionDays, targetLang);
  const goal = weeklyGoalProgress(usage.thisWeek, weeklyGoal);

  return {
    usage,
    weeklyGoal,
    targetLang,
    sourceLang,
    progressLevel,
    week,
    goal,
  };
}
