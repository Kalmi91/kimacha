import { useEffect, useMemo, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { useRouter } from 'expo-router';

import { Text } from '@/components/KText';
import { BrutalBox } from '@/components/grammar/Brutal';
import { ProgressBar } from '@/components/grammar/Themed';
import Colors from '@/constants/Colors';
import { fontSize, fontWeight, radius, spacing, tapTarget } from '@/constants/Theme';
import type { Level } from '@/data/words';
import { shownLabel } from '@/lib/grammar/levelTest';
import { levelTestRoute, hasSmallTest } from '@/lib/grammar/levelTestRoute';
import { hasSavedSmallRun } from '@/lib/grammar/smallTest';
import { getDb } from '@/lib/database';
import { overallScore, type TopicEvidence } from '@/lib/grammar/randomRound';
import { hasLesson, syllabusForLevel } from '@/lib/grammar/syllabus';
import { useGrammarColors } from '@/lib/grammarColors';
import { t } from '@/lib/i18n';
import { useTheme } from '@/lib/ThemeContext';

// The level part of the Grammar tab (both skins): the A1-C1 level buttons (one level selected, its lessons are listed
// below by the tab), the course bar (first-last level + overall %) and the test row of the selected level.

export function LevelButtons({ levels, selected, current, onSelect }: { levels: Level[]; selected: Level; current: Level; onSelect: (l: Level) => void }) {
  const { theme } = useTheme();
  const colors = Colors[theme];
  const g = useGrammarColors();
  const s = t().levelTabs;
  return (
    <View testID="grammar-level-buttons" style={styles.chipRow}>
      {levels.map((lvl) => {
        const on = lvl === selected;
        const label = s.levelButton(lvl);
        if (g.brutal) {
          return (
            <BrutalBox
              key={lvl}
              testID={`grammar-level-${lvl}`}
              fill={on ? 'a' : 'paper'}
              style={styles.chipOuter}
              boxStyle={styles.brutalChip}
              accessibilityLabel={label}
              accessibilityState={{ selected: on }}
              onPress={() => onSelect(lvl)}
            >
              <Text style={[styles.chipText, { color: on ? g.onFill : g.ink }]}>{lvl}</Text>
            </BrutalBox>
          );
        }
        return (
          <Pressable
            key={lvl}
            testID={`grammar-level-${lvl}`}
            accessibilityRole="button"
            accessibilityLabel={label}
            accessibilityState={{ selected: on }}
            style={[
              styles.chipOuter,
              styles.classicChip,
              { backgroundColor: on ? colors.tint : colors.card, borderColor: on || lvl === current ? colors.tint : colors.border },
            ]}
            onPress={() => onSelect(lvl)}
          >
            <Text style={[styles.chipText, { color: on ? colors.onTint : colors.text }]}>{lvl}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

// The course bar "A1–C1 · 34%": the percent is the existing overall score of the tab (all written lessons).
// With `onStart` the whole bar is a button (a second way into the Big test); without it it is a plain card.
export function OverallBar({ label, pct, onStart, running }: { label: string; pct: number; onStart?: () => void; running?: boolean }) {
  const { theme } = useTheme();
  const colors = Colors[theme];
  const g = useGrammarColors();
  const text = `${label} · ${pct}%`;
  // the same wording as the Big test card: while a test is running the bar continues it
  const startLabel = running ? t().bigTest.continue : t().levelTabs.courseBarStart;
  const bar = (
    <ProgressBar
      continuous
      pct={pct}
      brutalStyle={styles.brutalBar}
      trackStyle={styles.track}
      trackColor={colors.border}
      fillStyle={styles.fill}
      fillColor={colors.tint}
      fillProps={{ testID: 'grammar-overall-fill' }}
    />
  );
  if (g.brutal) {
    const inner = (
      <>
        <Text testID="grammar-overall-bar" style={[styles.cardTitle, { color: g.ink }]}>{text}</Text>
        {bar}
      </>
    );
    if (onStart) {
      return (
        <BrutalBox testID="grammar-course-bar-start" fill="paper" boxStyle={styles.card} accessibilityLabel={startLabel} onPress={onStart}>
          <View testID="grammar-overall" style={styles.barGap}>{inner}</View>
        </BrutalBox>
      );
    }
    return (
      <BrutalBox testID="grammar-overall" fill="paper" boxStyle={styles.card}>
        {inner}
      </BrutalBox>
    );
  }
  const card = (
    <View testID="grammar-overall" style={[styles.card, styles.classicCard, { backgroundColor: colors.card, borderColor: colors.border }]}>
      <Text testID="grammar-overall-bar" style={[styles.cardTitle, { color: colors.text }]}>{text}</Text>
      {bar}
    </View>
  );
  if (!onStart) return card;
  return (
    <Pressable testID="grammar-course-bar-start" accessibilityRole="button" accessibilityLabel={startLabel} onPress={onStart}>
      {card}
    </Pressable>
  );
}

export function LevelTestRow({
  level,
  learnedLang,
  contentLang,
  lessonPcts,
  evidence,
}: {
  level: Level;
  learnedLang: string;
  contentLang: string;
  lessonPcts: Map<string, number>;
  evidence: Map<string, TopicEvidence>;
}) {
  const { theme } = useTheme();
  const colors = Colors[theme];
  const g = useGrammarColors();
  const router = useRouter();
  const s = t().levelTabs;
  const ids = useMemo(
    () => syllabusForLevel(level, learnedLang).filter((tp) => hasLesson(learnedLang, tp.id)).map((tp) => tp.id),
    [level, learnedLang]
  );
  // the average over the level's written lessons of max(lesson %, test %), the same rule as the course bar
  const pct = overallScore(ids, lessonPcts, evidence);
  const shown = shownLabel(pct);
  const label = s.testRow(level, shown);
  const empty = ids.length === 0;
  const pair = `${contentLang}→${learnedLang}`;
  const [saved, setSaved] = useState(false);
  useEffect(() => {
    let alive = true;
    if (!hasSmallTest(level)) return;
    hasSavedSmallRun(getDb(), pair, level)
      .catch(() => false)
      .then((v) => {
        if (alive) setSaved(v);
      });
    return () => {
      alive = false;
    };
  }, [pair, level, evidence]);
  const open = () => router.push(levelTestRoute(level) as never);
  const bar = (
    <ProgressBar
      continuous
      pct={pct}
      brutalStyle={styles.brutalBar}
      trackStyle={styles.track}
      trackColor={colors.border}
      fillStyle={styles.fill}
      fillColor={colors.tint}
      fillProps={{ testID: `grammar-test-row-fill-${level}` }}
    />
  );
  if (g.brutal) {
    return (
      <BrutalBox
        testID={`grammar-test-row-${level}`}
        fill="paper"
        disabled={empty}
        dashed={empty}
        accessibilityLabel={label}
        boxStyle={styles.rowBox}
        onPress={open}
      >
        <Text style={[styles.rowText, { color: empty ? g.mu : g.ink }]}>{label}</Text>
        {saved && hasSmallTest(level) ? <Text testID={`grammar-test-row-resume-${level}`} style={[styles.rowText, { color: g.mu }]}>{s.resume}</Text> : null}
        {bar}
      </BrutalBox>
    );
  }
  return (
    <Pressable
      testID={`grammar-test-row-${level}`}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: empty }}
      disabled={empty}
      style={[styles.rowBox, styles.classicCard, { backgroundColor: colors.card, borderColor: colors.border, opacity: empty ? 0.45 : 1 }]}
      onPress={open}
    >
      <Text style={[styles.rowText, { color: colors.text }]}>{label}</Text>
      {saved && hasSmallTest(level) ? <Text testID={`grammar-test-row-resume-${level}`} style={[styles.rowText, { color: colors.tabIconDefault }]}>{s.resume}</Text> : null}
      {bar}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  chipRow: { flexDirection: 'row', gap: spacing.sm },
  chipOuter: { flex: 1 },
  chipText: { fontSize: fontSize.md, fontWeight: fontWeight.bold },
  // both skins: a finger target, never smaller than the tap target
  brutalChip: { minHeight: tapTarget, justifyContent: 'center', alignItems: 'center' },
  classicChip: { minHeight: tapTarget, justifyContent: 'center', alignItems: 'center', borderRadius: radius.md, borderWidth: 1.5 },
  card: { padding: spacing.md, gap: spacing.xs },
  classicCard: { borderRadius: radius.lg, borderWidth: 1 },
  barGap: { gap: spacing.xs },
  cardTitle: { fontSize: fontSize.md, fontWeight: fontWeight.bold },
  rowBox: { minHeight: tapTarget, justifyContent: 'center', padding: spacing.md, gap: spacing.xs },
  rowText: { fontSize: fontSize.sm, fontWeight: fontWeight.bold },
  track: { height: 4, borderRadius: 2, overflow: 'hidden' },
  fill: { height: '100%', borderRadius: 2 },
  brutalBar: { height: 8 },
});
