import { useState, type ReactNode } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { Text } from '@/components/KText';

import Colors from '@/constants/Colors';
import { fontSize, fontWeight, radius, spacing } from '@/constants/Theme';
import { t } from '@/lib/i18n';
import { useTheme } from '@/lib/ThemeContext';
import type { LessonTestQuestion } from '@/lib/grammar/lessonTest';
import { diffWords, type ResultTable } from '@/lib/grammar/resultDetail';
import FormTable from '@/components/grammar/FormTable';
import AnswerCompare from '@/components/grammar/AnswerCompare';
import AnswerFeedbackBox from '@/components/grammar/AnswerFeedbackBox';
import { useGrammarColors } from '@/lib/grammarColors';
import ExamButton from '@/components/exam/ExamButton';
import InlineAction from '@/components/learn/InlineAction';
import SpeakButton from '@/components/SpeakButton';
import MistypedButton from '@/components/grammar/MistypedButton';
import { FAB_CLEARANCE } from '@/components/learn/DockedAction';
import type { LookedUp } from '@/components/exam/ExamTypeCard';
import { useDockedAction } from '@/components/learn/DockSlot';

// The card after EVERY answer in the level test (FB571, FB578-580, FB588, FB589): the test no longer moves on by itself.
// Right: a green badge, the filled sentence with the right word in green, its translation, "Why not the others?" in place.
// Wrong: what was chosen or typed (the differing words marked), the right answer, the translation, the why, the same
// "Why not the others?" link (FB914), and for a form task the table with the asked cell. Next stays visible under the scrolling body; the lesson
// opens with a push (back returns to the test, nothing is lost).
export default function LevelTestFeedback({
  q,
  topicTitle,
  ok: counted,
  given,
  onNext,
  onRule,
  practiceCount = 0,
  onPractice,
  onAccept,
  lookedUp,
  acceptTestID = 'level-test-accept',
  replay,
}: {
  q: LessonTestQuestion;
  /** Absent in the lesson test (the learner is already inside the lesson): no title line. */
  topicTitle?: string;
  ok: boolean;
  /** What was pressed or typed; absent for "I don't know". */
  given?: string;
  onNext: () => void;
  /** "Open the lesson" under the box; absent in the lesson test. */
  onRule?: () => void;
  /** The test's wrong-answer card: "Practice this · N" below Next (the Practice run itself passes none). */
  practiceCount?: number;
  onPractice?: () => void;
  /** "I mistyped" under the answer box after a wrong answer: the learner owns up to a typo, the answer counts as right. */
  onAccept?: () => void;
  /** A grammar word of the question was looked up before the answer: it counts as wrong (`ok` is false), and what the answer itself was. */
  lookedUp?: LookedUp;
  acceptTestID?: string;
  /** Speaks again what the screen read aloud at answer time (same text, same language); absent where the screen speaks nothing. */
  replay?: () => void;
}) {
  const { theme } = useTheme();
  const colors = Colors[theme];
  const g = useGrammarColors();
  const s = t().randomRound;
  const l = t().levelTest;
  const [whyNotOpen, setWhyNotOpen] = useState(false);
  // Next goes on the screen's docked bar (tone next, the default label); without a dock host it stays in the footer
  const { docked, padBottom } = useDockedAction({ tone: 'next', testID: 'level-test-next', onPress: onNext });
  const d = q.detail;
  const card = q.view.card;
  // a right answer after a look at the word: it counts as wrong, but nothing in it is marked as a mistake
  const ok = counted || lookedUp === 'right';
  const marks = card === 'type' || card === 'tiles';
  const diff = !ok && marks && given !== undefined && q.review.answer !== '' ? diffWords(given, q.review.answer) : null;
  // a typed answer: the wrong letters are marked, as under a word card (a tiles answer keeps the word marks)
  const letterDiff = !ok && card === 'type' && given !== undefined && given.trim() !== '' && q.review.answer !== '';
  const givenLabel =card === 'type' ? l.youTyped : card === 'tiles' ? l.youBuilt : l.youChose;
  // FB914: after the answer stands ONE reason, only as much as needed: why the right one is right. The texts of the wrong
  // options wait behind "Why not the others?" (the chosen one first). A task with no reason of its own shows the chosen option's.
  const hasReason = (!!q.review.why && q.review.why !== d?.tr) || !!d?.because;
  const lead = !ok && !hasReason ? d?.whyNot?.find((w) => w.option === given) : undefined;
  const others = (d?.whyNot ?? []).filter((w) => w !== lead);
  const hasWhyNot = others.length > 0;
  // after a wrong typed answer: its own text, or which other form it is, else the rule before the table
  const typedText = !ok && card === 'type' ? (given !== undefined ? d?.explainTyped?.(given) : null) || (d?.table ? undefined : d?.rule) : undefined;

  const whyNotList = hasWhyNot ? (
    <View testID="level-test-whynot" style={styles.group}>
      <Text style={[styles.label, { color: colors.textMuted }]}>{l.whyNotTitle}</Text>
      {[...others]
        .sort((a, b) => Number(b.option === given) - Number(a.option === given))
        .map((w) => (
          <Text key={w.option} style={[styles.why, { color: colors.text }]}>
            <Text style={{ fontWeight: fontWeight.bold }}>{w.option}</Text>
            {`: ${w.text}`}
          </Text>
        ))}
    </View>
  ) : null;

  const words = (list: { w: string; diff: boolean }[], bad: boolean): ReactNode =>
    list.map((x, i) => (
      <Text
        key={i}
        style={
          x.diff
            ? bad
              ? { color: colors.dangerText, textDecorationLine: 'line-through' }
              : { color: colors.successText, fontWeight: fontWeight.bold }
            : undefined
        }
      >
        {i > 0 ? ' ' : ''}
        {x.w}
      </Text>
    ));

  return (
    <View style={styles.flex}>
      <ScrollView testID="level-test-scroll" persistentScrollbar contentContainerStyle={[styles.body, docked && { paddingBottom: padBottom }]} keyboardShouldPersistTaps="handled">
        {topicTitle ? (
          <Text testID="level-test-topic" style={[styles.topicTitle, { color: colors.text }]}>
            {topicTitle}
          </Text>
        ) : null}
        <AnswerFeedbackBox correct={counted} testID="level-test-feedback-box" badgeLabel={lookedUp ? t().grammar.termWrong : ok ? s.correct : s.wrong} badgeTestID="level-test-feedback-badge" style={styles.brutalCard}>
          {lookedUp === 'right' ? (
            <Text testID="level-test-feedback-looked-up" style={[styles.line, { color: colors.text }]}>{t().grammar.termRight}</Text>
          ) : null}
          {ok && d?.filled ? (
            <Text testID="level-test-feedback-sentence" style={[styles.question, { color: colors.text }]}>
              {d.filled.before}
              <Text style={{ color: colors.successText, fontWeight: fontWeight.bold }}>{d.filled.word}</Text>
              {d.filled.after}
            </Text>
          ) : (
            <Text testID="level-test-feedback-question" style={[styles.question, { color: colors.text }]}>
              {q.review.question}
            </Text>
          )}
          {letterDiff ? (
            <AnswerCompare typed={given ?? ''} correct={q.review.answer} g={g} />
          ) : null}
          {!letterDiff && !ok && given !== undefined && given !== '' ? (
            <Text testID="level-test-feedback-given" style={[styles.line, { color: colors.text }]}>
              {`${givenLabel}: `}
              {diff ? words(diff.typed, true) : <Text style={{ color: colors.dangerText, textDecorationLine: 'line-through' }}>{given}</Text>}
            </Text>
          ) : null}
          {!letterDiff && q.review.answer !== '' && (ok ? !d?.filled : true) ? (
            <>
              <Text style={[styles.label, { color: colors.textMuted }]}>{t().exam.correctAnswer}</Text>
              <Text testID="level-test-feedback-answer" style={[styles.answer, { color: colors.successText }]}>
                {diff ? words(diff.right, false) : q.review.answer}
              </Text>
            </>
          ) : null}
          {d?.tr ? (
            <Text testID="level-test-feedback-tr" style={[styles.tr, { color: colors.textMuted }]}>
              {d.tr}
            </Text>
          ) : null}
          {q.review.why && q.review.why !== d?.tr ? (
            <Text testID="level-test-feedback-why" style={[styles.why, { color: colors.successText }]}>
              {q.review.why}
            </Text>
          ) : null}
          {d?.because ? (
            <Text testID="level-test-feedback-because" style={[styles.because, { color: colors.text }]}>
              {d.because}
            </Text>
          ) : null}
          {typedText ? (
            <Text testID="level-test-feedback-typed" style={[styles.why, { color: colors.text }]}>
              {typedText}
            </Text>
          ) : null}
          {lead ? (
            <Text testID="level-test-feedback-chosen" style={[styles.why, { color: colors.text }]}>
              <Text style={{ fontWeight: fontWeight.bold }}>{lead.option}</Text>
              {`: ${lead.text}`}
            </Text>
          ) : null}
          {hasWhyNot ? (
            whyNotOpen ? (
              whyNotList
            ) : (
              <Pressable testID="level-test-whynot-link" accessibilityRole="button" onPress={() => setWhyNotOpen(true)}>
                <Text style={[styles.link, { color: colors.tintText }]}>{l.whyNotLink}</Text>
              </Pressable>
            )
          ) : null}
          {!ok && d?.table ? <TableView table={d.table} /> : null}
          {replay && !g.brutal ? <SpeakButton testID="level-test-speak" onPress={replay} style={styles.speak} iconStyle={styles.speakIcon} /> : null}
        </AnswerFeedbackBox>
        {replay && g.brutal ? <SpeakButton testID="level-test-speak" onPress={replay} brutalStyle={styles.speakBrutal} /> : null}
        {!ok && !lookedUp && onAccept ? <MistypedButton testID={acceptTestID} onPress={onAccept} /> : null}
        {!ok && onPractice && practiceCount > 0 ? (
          <ExamButton testID="level-test-practice" secondary label={l.practiceButton(practiceCount)} onPress={onPractice} />
        ) : null}
        {onRule ? <ExamButton testID="level-test-rule" secondary label={l.openLesson} onPress={onRule} /> : null}
      </ScrollView>
      {docked ? null : (
        <View style={styles.buttons}>
          <InlineAction tone="next" testID="level-test-next" onPress={onNext} />
        </View>
      )}
    </View>
  );
}

// A page without the feedback card (the small test's miss page) docks its Next the same way; the spacer keeps the scroller's end clear of the bar.
export function DockNext({ testID, onPress }: { testID: string; onPress: () => void }) {
  const { padBottom } = useDockedAction({ tone: 'next', testID, onPress });
  return <View style={{ height: padBottom }} />;
}

export function TableView({
  table,
  compact = false,
  onHighlightLayout,
}: {
  table: ResultTable;
  /** Smaller rows and no title: for the Practice rule box above the keyboard. */
  compact?: boolean;
  /** The y of the highlighted row inside the table, so a scroll box can bring it into view. */
  onHighlightLayout?: (y: number) => void;
}) {
  const { theme } = useTheme();
  const colors = Colors[theme];
  return (
    <View testID="level-test-table" style={styles.group}>
      {compact ? null : <Text style={[styles.label, { color: colors.textMuted }]}>{table.title}</Text>}
      {table.form ? (
        <FormTable
          model={table.form.model}
          learnedLang={table.form.lang}
          highlight={{ ...table.form.hl, testID: 'level-test-table-hl' }}
          compact={compact}
          onHighlightLayout={onHighlightLayout}
        />
      ) : (
      <View style={[styles.table, { borderColor: colors.border }]}>
        <View style={styles.row}>
          {table.header.map((h, c) => (
            <Text key={c} style={[styles.cell, compact && styles.cellCompact, styles.headCell, { color: colors.textMuted }]}>
              {h}
            </Text>
          ))}
        </View>
        {table.rows.map((row, r) => (
          <View key={r} style={styles.row} onLayout={table.hl?.row === r && onHighlightLayout ? (e) => onHighlightLayout(e.nativeEvent.layout.y) : undefined}>
            {row.map((cell, c) => {
              const hl = table.hl?.row === r && table.hl.col === c;
              return (
                <Text
                  key={c}
                  testID={hl ? 'level-test-table-hl' : undefined}
                  style={[styles.cell, compact && styles.cellCompact, { color: colors.text }, hl && { backgroundColor: colors.successFill + '40', fontWeight: fontWeight.bold }]}
                >
                  {cell}
                </Text>
              );
            })}
          </View>
        ))}
      </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  body: { padding: spacing.lg, gap: spacing.md },
  brutalCard: { padding: spacing.lg, gap: spacing.md },
  topicTitle: { fontSize: fontSize.lg, fontWeight: fontWeight.semibold, textAlign: 'center', marginTop: spacing.sm },
  question: { fontSize: fontSize.md, fontWeight: fontWeight.semibold, textAlign: 'center' },
  line: { fontSize: fontSize.md, textAlign: 'center' },
  label: { fontSize: fontSize.sm, textAlign: 'center' },
  answer: { fontSize: fontSize.md, fontWeight: fontWeight.semibold, textAlign: 'center' },
  tr: { fontSize: fontSize.sm, fontStyle: 'italic', textAlign: 'center' },
  why: { fontSize: fontSize.sm, textAlign: 'center' },
  because: { fontSize: fontSize.md, textAlign: 'center' },
  link: { fontSize: fontSize.md, fontWeight: fontWeight.semibold, textAlign: 'center' },
  group: { gap: spacing.xs },
  table: { borderWidth: 1, borderRadius: radius.sm, overflow: 'hidden' },
  row: { flexDirection: 'row' },
  cell: { flex: 1, fontSize: fontSize.sm, padding: spacing.xs },
  cellCompact: { paddingVertical: 2 },
  headCell: { fontWeight: fontWeight.semibold },
  speak: { alignSelf: 'center', padding: 4 },
  speakIcon: { fontSize: 22 },
  speakBrutal: { alignSelf: 'center' },
  buttons: { gap: spacing.md, paddingHorizontal: spacing.lg, paddingTop: spacing.sm, paddingBottom: FAB_CLEARANCE },
});
