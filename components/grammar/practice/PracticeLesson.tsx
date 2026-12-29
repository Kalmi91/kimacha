import { useMemo, useState, type ReactElement, type ReactNode, type RefObject } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';

import GradientFill from '@/components/GradientFill';
import { themedDockPad } from '@/components/grammar/Brutal';
import { ChangeSection, FormsSection, RulesSection, SectionTitle, WordsSection } from '@/components/grammar/practice/PracticeSections';
import { usePracticeColors } from '@/components/grammar/practice/parts';
import { styles as topicStyles } from '@/components/grammar/GrammarTopic.styles';
import { accentColor } from '@/components/grammar/Themed';
import BarNote from '@/components/BarNote';
import { Text } from '@/components/KText';
import SpeakButton from '@/components/SpeakButton';
import XpChip from '@/components/XpChip';
import { t } from '@/lib/i18n';
import { meterPair, meterTrack } from '@/lib/grammar/a2Colors';
import {
  EXERCISE_IDS,
  exerciseBestShare,
  exerciseOf,
  exerciseShare,
  progressFromRows,
  textOf,
  type ExerciseId,
  type LessonPractice,
} from '@/lib/grammar/lessonPractice';
import type { ContentLang, LessonBlock } from '@/lib/grammar/lessonTypes';
import { getScrollY, setScrollY } from '@/lib/grammar/scrollMemory';
import { topicLessonPercent } from '@/lib/grammar/lessonScore';
import type { GrammarKind } from '@/lib/games/content';
import type { ProgressRow } from '@/lib/grammar/useGrammarTopic';

// The lesson page of "Preterite or imperfect?" (shown instead of the generic lesson page when `practiceFor` gives the lesson its
// practice): a sticky header with the title row and ONE thin continuous gradient bar, the rules, the words per tense, the verbs
// whose meaning changes, the tabbed forms table, then the lesson test button and the 8 exercise buttons. Each exercise button
// is grey at 0 and fills pink to cyan by the share of its different items answered right.

const HEX = /^#[0-9a-fA-F]{6}$/;
const hexOr = (c: string | undefined, fallback: string): string => (c && HEX.test(c) ? c : fallback);

/** The gradient colours: the skin's progress pair where it has one, else its two accents. */
function useMeterColors() {
  const { g, colors } = usePracticeColors();
  const [from, to] = meterPair(hexOr(g.b, colors.accent), hexOr(g.a, colors.tint));
  return {
    from: hexOr(g.extra.progressFill, from),
    to: hexOr(g.extra.progressFill2, to),
    track: meterTrack(g.extra.progressTrack, colors.border, colors.text),
    ink: g.onB,
  };
}

export function LessonBar({ pct }: { pct: number }) {
  const { g } = usePracticeColors();
  const { from, to, track } = useMeterColors();
  return (
    <View style={[styles.barRow, { backgroundColor: g.bg }]}>
      <View style={styles.barPlace}>
        <View
          testID="practice-bar"
          accessibilityRole="progressbar"
          accessibilityLabel={t().grammar.practice.progressLabel}
          accessibilityValue={{ min: 0, max: 100, now: pct }}
          style={[styles.track, { backgroundColor: track }]}
        >
          <View testID="practice-bar-fill" style={[styles.fill, { width: `${pct}%` }]}>
            <View style={styles.gradient}>
              <GradientFill from={from} to={to} />
            </View>
          </View>
        </View>
        <BarNote />
      </View>
      <Text testID="practice-percent" style={[styles.percent, { color: g.text }]}>{`${pct}%`}</Text>
    </View>
  );
}

export function ExerciseButton({ id, label, share, first, onPress }: { id: ExerciseId; label: string; share: number; first: boolean; onPress: () => void }) {
  const { colors } = usePracticeColors();
  const { from, to, track, ink } = useMeterColors();
  const [w, setW] = useState(0);
  const pct = Math.round(share * 100);
  return (
    <Pressable
      testID={`grammar-start-${id}`}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityValue={{ min: 0, max: 100, now: pct }}
      onPress={onPress}
      onLayout={(e) => setW(e.nativeEvent.layout.width)}
      style={[styles.btn, first && topicStyles.startBtn, { backgroundColor: track, borderColor: colors.border }]}
    >
      <Text style={[styles.btnText, { color: colors.text }]}>{label}</Text>
      {share > 0 ? (
        <View testID={`grammar-start-${id}-fill`} pointerEvents="none" style={[styles.btnFill, { width: `${share * 100}%` }]}>
          <View style={StyleSheet.absoluteFill}>
            <GradientFill from={from} to={to} />
          </View>
          <View style={[styles.btnInner, w > 0 ? { width: w } : { width: '100%' }]}>
            <Text style={[styles.btnText, { color: ink }]}>{label}</Text>
          </View>
        </View>
      ) : null}
    </Pressable>
  );
}

/** The old kind a round of the exercise also scored before the own best row existed (pick and trans had none). */
const OLD_KIND: Partial<Record<ExerciseId, GrammarKind>> = { choice: 'choice', match: 'match', why: 'why', order: 'order', opencloze: 'opencloze', transform: 'transform' };

export default function PracticeLesson({
  practice,
  topicId,
  contentLang,
  learnedLang,
  tables,
  header,
  progressRows,
  speaking,
  onToggleSpeech,
  scrollRef,
  testBlock,
  onStart,
}: {
  practice: LessonPractice;
  topicId: string;
  contentLang: ContentLang;
  /** The learned language: the bar shows the course list's % of the lesson. */
  learnedLang: string;
  /** The lesson's own verb tables (the forms card is read from them). */
  tables: LessonBlock[];
  /** The title row: back button, title, level. */
  header: ReactElement;
  progressRows: ProgressRow[];
  speaking: boolean;
  onToggleSpeech: () => void;
  scrollRef: RefObject<ScrollView | null>;
  /** The lesson test button and its note (the lesson page's own, with its unlock rule). */
  testBlock: ReactNode;
  onStart: (id: ExerciseId) => void;
}) {
  const { g, colors } = usePracticeColors();
  const s = t();
  const { page } = practice;
  const progress = useMemo(() => progressFromRows(progressRows, practice), [progressRows, practice]);
  const pct = topicLessonPercent(progressRows, learnedLang, topicId) ?? 0;
  const accentText = accentColor(g, colors.tintText);
  return (
    <View style={[topicStyles.container, { backgroundColor: colors.background }]}>
      {/* sticky: the title row and the bar stay above the scrolling lesson */}
      {header}
      <LessonBar pct={pct} />
      <ScrollView
        ref={scrollRef}
        contentContainerStyle={[styles.body, themedDockPad(g)]}
        onScroll={(e) => setScrollY(topicId, e.nativeEvent.contentOffset.y)}
        scrollEventThrottle={100}
        onContentSizeChange={() => scrollRef.current?.scrollTo({ y: getScrollY(topicId), animated: false })}
      >
        <View testID="lesson-reading-xp">
          <XpChip />
        </View>
        <SectionTitle>{textOf(page.sections.rules, contentLang)}</SectionTitle>
        <SpeakButton
          testID="speakToggle"
          speaking={speaking}
          style={topicStyles.readRow}
          brutalStyle={topicStyles.readRowBrutal}
          iconStyle={topicStyles.speak}
          labelStyle={[topicStyles.readLabel, { color: accentText }]}
          label={s.grammar.readAloud}
          onPress={onToggleSpeech}
          hitSlop={10}
        />
        <RulesSection practice={practice} lang={contentLang} />

        <SectionTitle>{textOf(page.sections.words, contentLang)}</SectionTitle>
        <Text style={[styles.hint, { color: g.mu }]}>{textOf(page.hints.words, contentLang)}</Text>
        <WordsSection practice={practice} lang={contentLang} />

        <SectionTitle>{textOf(page.sections.change, contentLang)}</SectionTitle>
        <ChangeSection practice={practice} lang={contentLang} />

        <SectionTitle>{textOf(page.sections.forms, contentLang)}</SectionTitle>
        <Text style={[styles.hint, { color: g.mu }]}>{textOf(page.hints.forms, contentLang)}</Text>
        <FormsSection practice={practice} tables={tables} lang={contentLang} />

        <View style={styles.practice}>
          {testBlock}
          {EXERCISE_IDS.map((id, i) => (
            <ExerciseButton
              key={id}
              id={id}
              label={textOf(exerciseOf(practice, id).title, contentLang)}
              share={exerciseBestShare(progressRows, topicId, id, OLD_KIND[id] ? [OLD_KIND[id]!] : [], exerciseShare(exerciseOf(practice, id).items, progress[id]))}
              first={i === 0}
              onPress={() => onStart(id)}
            />
          ))}
        </View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  body: { paddingHorizontal: 16, paddingBottom: 56, gap: 10 },
  barPlace: { flex: 1 },
  barRow: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 16, paddingBottom: 6 },
  track: { height: 6, borderRadius: 3, overflow: 'hidden' },
  fill: { height: '100%', overflow: 'hidden' },
  gradient: { height: '100%', width: '100%' },
  percent: { fontSize: 14, fontWeight: '600', minWidth: 38, textAlign: 'right' },
  hint: { fontSize: 14, marginBottom: 2 },
  practice: { gap: 14, marginTop: 24 },
  btn: { minHeight: 50, borderRadius: 14, borderWidth: 1, overflow: 'hidden', alignItems: 'center', justifyContent: 'center' },
  btnText: { fontSize: 16, fontWeight: '600' },
  btnFill: { position: 'absolute', left: 0, top: 0, bottom: 0, overflow: 'hidden' },
  btnInner: { height: '100%', alignItems: 'center', justifyContent: 'center' },
});
