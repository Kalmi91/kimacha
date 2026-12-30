import { useState } from 'react';
import { Platform, StyleSheet, View, ScrollView, type ViewStyle } from 'react-native';
import { Text } from '@/components/KText';
import { ProgressBar } from '@/components/grammar/Themed';
import { useRouter } from 'expo-router';
import Colors from '@/constants/Colors';
import { legibleOn } from '@/constants/Skins';
import { PAGE, useColumnWidth, useWideLayout } from '@/lib/useWideLayout';
import { useTheme } from '@/lib/ThemeContext';
import { useGrammarColors } from '@/lib/grammarColors';
import { t } from '@/lib/i18n';
import { pairOf, type Lang } from '@/lib/languagePair';
import { daysUntil, type ScheduleBucketKey } from '@/lib/schedulePreview';
import ScreenFeedback from '@/lib/screenFeedback';
import { Card, softCaseStyle } from '@/components/grammar/Brutal';
import { SkinBackdrop } from '@/components/skins/Slots';
import BoardSection from '@/components/board/BoardSection';
import LevelCard from '@/components/stats/LevelCard';
import WeekChart from '@/components/stats/WeekChart';
import { useHasSession } from '@/lib/cloud/useHasSession';
import { useStatsScreen } from '@/lib/stats/useStatsScreen';

export default function StatsScreen() {
  const { theme } = useTheme();
  const colors = Colors[theme];
  const s = t();
  const router = useRouter();
  const {
    usage, known, graduated, reviewsToday, weeklyGoal, schedule, targetLang, sourceLang, progressLevel, week, goal,
  } = useStatsScreen();

  const g = useGrammarColors();
  // On the brutalist palette the big numbers are in ink at weight 500 (the a / b color may be unreadable on paper).
  const tileValueStyle = (c: string) => [styles.tileValue, g.brutal ? { color: g.ink, fontWeight: '500' as const } : { color: c }];

  // Minutes as hours with one decimal, dropping a trailing ".0" (7.0 -> "7").
  const hours = (minutes: number) => {
    const value = Math.round((minutes / 60) * 10) / 10;
    return Number.isInteger(value) ? String(value) : value.toFixed(1);
  };

  const bucketLabel: Record<ScheduleBucketKey, string> = {
    today: s.stats.scheduleToday,
    tomorrow: s.stats.scheduleTomorrow,
    days2to3: s.stats.scheduleDays2to3,
    days4to7: s.stats.scheduleDays4to7,
    later: s.stats.scheduleLater,
  };

  // "when does it refresh" in the learner's own words: a clock time while the
  // next card is close, a day count once it is further out.
  const nextRefreshLabel = (iso: string) => {
    const due = new Date(iso);
    const days = daysUntil(due, new Date());
    const time = due.toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' });
    if (days <= 0) return s.stats.scheduleNextToday(time);
    if (days === 1) return s.stats.scheduleNextTomorrow(time);
    return s.stats.scheduleNextDays(days);
  };

  // on web the leaderboard needs a cloud account: it comes and goes with login and logout
  const hasSession = useHasSession();
  const hasBoard = Platform.OS !== 'web' || hasSession;
  const [boardOpen, setBoardOpen] = useState(false);

  // A laptop window: the blocks flow in two columns.
  const wide = useWideLayout();
  useColumnWidth(PAGE);

  return (
    <View style={[styles.container, { backgroundColor: colors.background }]}>
      <SkinBackdrop />
      <ScrollView style={styles.container} contentContainerStyle={[styles.content, g.brutal && styles.brutalContent]}>
      <View style={wide && WIDE_COLUMNS}>
      <View style={wide && WIDE_BLOCK}>
      <Text style={[styles.sectionLabel, { color: colors.tabIconDefault }, softCaseStyle(g)]}>{s.stats.last7Days}</Text>
      {week.some(day => day.total > 0) ? (
        <WeekChart days={week} target={targetLang} />
      ) : (
        <Text style={[styles.noData, { color: colors.tabIconDefault }]}>{s.stats.noData}</Text>
      )}
      </View>

      <View style={wide && WIDE_BLOCK}>
      {hasBoard && <BoardSection open={boardOpen} onToggle={() => setBoardOpen(v => !v)} />}
      </View>

      <View style={wide && WIDE_BLOCK}>
      {progressLevel && <LevelCard progress={progressLevel} onExam={level => router.push({ pathname: '/exam', params: { level, whole: '1' } })} />}
      </View>

      <View style={wide && WIDE_BLOCK}>
      {/* weekly goal, the rolling 7-day total measured against the target
          set in Settings, with an explicit warning while it's still short. */}
      <Text style={[styles.sectionLabel, { color: colors.tabIconDefault }, softCaseStyle(g)]}>{s.stats.weeklyGoal}</Text>
      <Card classicStyle={styles.goalCard} boxStyle={styles.goalBox} style={styles.goalOuter}>
        <Text style={[styles.goalValue, { color: colors.text }, g.brutal && styles.brutalValue]}>
          {s.stats.goalProgress(hours(usage.thisWeek), hours(weeklyGoal))}
        </Text>
        <ProgressBar
          testID="stats-goal-bar"
          pct={goal.pct * 100}
          fillWidth={Math.round(goal.pct * 100)}
          trackStyle={styles.goalTrack}
          trackColor={colors.background}
          fillStyle={styles.goalFill}
          fillColor={goal.behind ? colors.tint : colors.successFill}
        />
        {/* a reached goal is the celebration, not a footnote, so it gets
            the trophy and the big type. */}
        {goal.behind ? (
          <Text style={[styles.goalStatus, { color: legibleOn('#EAB308', colors.card) }]}>{s.stats.goalBehind(hours(goal.remaining))}</Text>
        ) : (
          <>
            <Text style={styles.goalDoneEmoji}>🏆</Text>
            <Text variant="title" style={[styles.goalDoneTitle, { color: colors.successText }]}>{s.stats.goalReached}</Text>
          </>
        )}
      </Card>

      </View>

      <View style={wide && WIDE_BLOCK}>
      <Text style={[styles.sectionLabel, { color: colors.tabIconDefault }, !wide && styles.later, softCaseStyle(g)]}>
        {s.stats.learningProgress}
      </Text>
      <View style={styles.tileRow}>
        <Card style={styles.tile} classicStyle={styles.tileClassic} boxStyle={styles.tileBox}>
          <Text style={tileValueStyle(colors.accent)}>{known}</Text>
          <Text style={[styles.tileLabel, { color: colors.tabIconDefault }]}>{s.stats.known21}</Text>
        </Card>
        <Card style={styles.tile} classicStyle={styles.tileClassic} boxStyle={styles.tileBox}>
          <Text style={tileValueStyle(colors.accent)}>{graduated}</Text>
          <Text style={[styles.tileLabel, { color: colors.tabIconDefault }]}>{s.stats.graduatedLabel}</Text>
        </Card>
      </View>
      <View style={styles.tileRow}>
        <Card style={styles.tile} classicStyle={styles.tileClassic} boxStyle={styles.tileBox}>
          <Text style={tileValueStyle(colors.accent)}>{reviewsToday}</Text>
          <Text style={[styles.tileLabel, { color: colors.tabIconDefault }]}>{s.stats.reviewsToday}</Text>
        </Card>
      </View>

      </View>

      <View style={wide && WIDE_BLOCK}>
      {/* where the words went, how many wait now and how many sit in
          each distance bucket, plus the moment the queue next refills. */}
      <Text style={[styles.sectionLabel, { color: colors.tabIconDefault }, !wide && styles.later, softCaseStyle(g)]}>
        {s.stats.schedule}
      </Text>
      {schedule.dueNow === 0 && schedule.scheduled === 0 ? (
        <Text style={[styles.noData, { color: colors.tabIconDefault }]}>{s.stats.scheduleEmpty}</Text>
      ) : (
        <Card classicStyle={styles.scheduleCard} style={styles.scheduleOuter}>
          <View style={styles.scheduleRow}>
            <Text style={[styles.scheduleLabel, { color: colors.text }]}>{s.stats.scheduleDueNow}</Text>
            <Text style={[styles.scheduleValue, { color: colors.tintText }]}>
              {s.stats.scheduleWords(schedule.dueNow)}
            </Text>
          </View>
          {schedule.buckets.map(bucket => (
            <View key={bucket.key} style={styles.scheduleRow}>
              <Text style={[styles.scheduleLabel, { color: colors.tabIconDefault }]}>
                {bucketLabel[bucket.key]}
              </Text>
              <Text style={[styles.scheduleValue, { color: colors.text }]}>
                {s.stats.scheduleWords(bucket.count)}
              </Text>
            </View>
          ))}
          <Text style={[styles.scheduleFooter, { color: colors.tabIconDefault }]}>
            {s.stats.scheduleWaiting(schedule.scheduled)}
            {schedule.nextDue ? ` · ${s.stats.scheduleNext(nextRefreshLabel(schedule.nextDue))}` : ''}
          </Text>
        </Card>
      )}
      </View>
      </View>
      </ScrollView>

      {/* the 💬 button goes into the navigator's header (right end), not over the list. */}
      <ScreenFeedback placement="header" level="-" languagePair={pairOf(targetLang as Lang, sourceLang)} currentCard="stats-tab" />
    </View>
  );
}

// CSS columns are react-native-web's; RN's types do not have them. A block is never cut in two.
const WIDE_COLUMNS = { display: 'block', columnCount: 2, columnGap: 24 } as unknown as ViewStyle;
const WIDE_BLOCK = { breakInside: 'avoid', marginBottom: 12 } as unknown as ViewStyle;

const styles = StyleSheet.create({
  later: { marginTop: 24 },
  container: {
    flex: 1,
  },
  content: {
    padding: 24,
  },
  tileRow: {
    flexDirection: 'row',
    gap: 12,
    marginBottom: 12,
  },
  tile: {
    flex: 1,
  },
  tileClassic: {
    borderRadius: 14,
    paddingVertical: 16,
    paddingHorizontal: 12,
    alignItems: 'center',
  },
  // inside of the brutalist box.
  tileBox: { paddingVertical: 14, paddingHorizontal: 12, alignItems: 'center' },
  goalOuter: { marginBottom: 24 },
  scheduleOuter: { marginBottom: 12 },
  goalBox: { padding: 16, gap: 10 },
  brutalContent: { paddingBottom: 32 },
  brutalValue: { fontWeight: '500' },
  tileValue: {
    fontSize: 26,
    fontWeight: '800',
  },
  tileLabel: {
    fontSize: 12,
    fontWeight: '600',
    marginTop: 4,
    textAlign: 'center',
  },
  sectionLabel: {
    fontSize: 13,
    fontWeight: '600',
    textTransform: 'uppercase',
    letterSpacing: 0.5,
    marginBottom: 12,
  },
  // weekly-goal card, value + progress bar + behind/reached status.
  goalCard: {
    borderRadius: 12,
    padding: 16,
    marginBottom: 24,
    gap: 10,
  },
  goalValue: {
    fontSize: 20,
    fontWeight: '700',
  },
  goalTrack: {
    height: 10,
    borderRadius: 5,
    overflow: 'hidden',
  },
  goalFill: {
    height: '100%',
    borderRadius: 5,
  },
  goalDoneEmoji: { fontSize: 48, textAlign: 'center', marginTop: 4 },
  goalDoneTitle: { fontSize: 24, fontWeight: '800', textAlign: 'center' },
  goalStatus: {
    fontSize: 13,
    fontWeight: '600',
  },
  noData: {
    fontSize: 14,
    marginBottom: 20,
  },
  // schedule card, one row per distance bucket + a footer summary.
  scheduleCard: {
    borderRadius: 12,
    padding: 16,
    marginBottom: 12,
    gap: 8,
  },
  scheduleRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  scheduleLabel: {
    fontSize: 14,
    fontWeight: '600',
  },
  scheduleValue: {
    fontSize: 15,
    fontWeight: '700',
  },
  scheduleFooter: {
    fontSize: 12,
    marginTop: 4,
  },
});
