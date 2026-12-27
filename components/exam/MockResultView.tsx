import { Fragment } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { Text } from '@/components/KText';

import Colors from '@/constants/Colors';
import { fontSize, fontWeight, lineHeight, radius, spacing } from '@/constants/Theme';
import { Card } from '@/components/grammar/Brutal';
import { FAB_CLEARANCE } from '@/components/learn/DockedAction';
import ResultBadge from '@/components/ResultBadge';
import type { MockResult } from '@/lib/exam/mock/score';
import { t } from '@/lib/i18n';
import { useTheme } from '@/lib/ThemeContext';
import ExamButton from './ExamButton';

// the mock exam's result sheet (verdict, per-paper bars, per-group rows, abbreviation note) and the
// review (per item the question, your answer, the correct answer; a speaking task per turn: the examiner's question, what you
// said, the marks, the word count and the model answer). The speaking band counts once the paper has a task, with one sentence
// under it on what the scoring measures; a paper with no speaking task stays "not included".

type Props = {
  result: MockResult;
  timedOut: boolean;
  onReview: () => void;
  onRetry: () => void;
  onExit: () => void;
  /** The exam is at the official length (B1 and up), so the "shorter, scaled" note does not apply. */
  fullLength?: boolean;
  /** A tagged gap was missed: its grammar topics now stand first in the Grammar tab's weakest list. */
  grammarMissed?: boolean;
};

export function MockResultView({ result, timedOut, onReview, onRetry, onExit, fullLength, grammarMissed }: Props) {
  const { theme } = useTheme();
  const colors = Colors[theme];
  const s = t().mockExam;
  return (
    <ScrollView contentContainerStyle={styles.body}>
      <Card classicStyle={styles.card} boxStyle={styles.brutalCard}>
        <ResultBadge verdict testID="mock-verdict" correct={result.passed} label={result.passed ? s.passed : s.notPassed} align="center" />
        {result.provisional && (
          <Text style={[styles.note, { color: colors.textMuted }]}>
            {result.rule.kind === 'total' ? s.provisionalNoteTotal : result.rule.kind === 'average' ? s.provisionalNoteAverage : s.provisionalNote}
          </Text>
        )}
        {timedOut && <Text style={[styles.note, { color: colors.warningText }]}>{s.timeUp}</Text>}
        {result.skills.map((p) => (
          <Fragment key={p.skill}>
            <Text testID={`mock-band-${p.skill}`} style={[styles.line, { color: p.included ? colors.text : colors.textMuted }]}>
              {!p.included ? s.bandNotIncluded(p.name) : p.scale !== undefined ? s.mockBandScale(p.name, p.scale, p.points, p.maxPoints) : s.bandLine(p.name, p.points, p.maxPoints)}
            </Text>
            {p.skill === 'speaking' && p.included && (
              <Text testID="mock-speaking-note" style={[styles.note, { color: colors.textMuted }]}>
                {s.speakingScoreNote}
              </Text>
            )}
          </Fragment>
        ))}
        {result.rule.kind === 'groups' &&
          result.rule.groups.map((g, i) => (
            <Text key={i} testID={`mock-group-${i + 1}`} style={[styles.line, { color: g.passed ? colors.successText : colors.dangerText }]}>
              {s.groupLine(i + 1, g.points, g.of, g.needed, g.passed, g.provisional)}
            </Text>
          ))}
        {result.rule.kind === 'total' && (
          <Text testID="mock-total" style={[styles.line, { color: result.rule.passed ? colors.successText : colors.dangerText }]}>
            {s.totalLine(result.rule.points, result.rule.of, result.rule.needed, result.rule.passed, result.rule.provisional)}
          </Text>
        )}
        {result.rule.kind === 'average' && (
          <Text testID="mock-average" style={[styles.line, { color: result.rule.passed ? colors.successText : colors.dangerText }]}>
            {result.rule.each
              ? s.eachLine(
                  result.rule.passPct,
                  result.skills.filter((sk) => result.rule.kind === 'average' && result.rule.below?.includes(sk.skill)).map((sk) => sk.name),
                  result.rule.passed,
                  result.rule.provisional,
                )
              : s.averageLine(result.rule.pct, result.rule.passPct, result.rule.passed, result.rule.provisional)}
          </Text>
        )}
        {result.rule.kind === 'scale' && (
          <>
            <Text testID="mock-scale" style={[styles.line, { color: result.rule.passed ? colors.successText : colors.dangerText }]}>
              {s.mockScaleLine(result.rule.points, result.rule.needed, result.rule.passed, result.rule.provisional)}
            </Text>
            <Text testID="mock-scale-note" style={[styles.note, { color: colors.textMuted }]}>
              {s.mockScaleNote}
            </Text>
          </>
        )}
        <Text style={[styles.note, { color: colors.textMuted }]}>{fullLength ? s.fullNote : s.shortNote}</Text>
        {grammarMissed && (
          <Text testID="mock-missed-note" style={[styles.note, { color: colors.textMuted }]}>
            {s.missedNote}
          </Text>
        )}
      </Card>
      <ExamButton testID="mock-review" label={s.checkAnswers} onPress={onReview} />
      <ExamButton testID="mock-retry" secondary label={s.tryAgain} onPress={onRetry} />
      <ExamButton testID="mock-exit" secondary label={s.exit} onPress={onExit} />
    </ScrollView>
  );
}

type ReviewItem = MockResult['papers'][number]['tasks'][number]['items'][number];

/** Only a speaking task's items carry the examiner's question (`group`): the review shows those per turn. */
const hasTurns = (items: ReviewItem[]) => items.some((it) => it.group !== undefined);

/** The items of a speaking task, cut into its turns: the engine gives a turn's points and then its word-count item (label "≥ n"). */
function turnsOf(items: ReviewItem[]): ReviewItem[][] {
  const turns: ReviewItem[][] = [];
  for (const it of items) {
    const cur = turns[turns.length - 1];
    if (cur && cur[0].group === it.group && !cur[cur.length - 1].label.startsWith('≥')) cur.push(it);
    else turns.push([it]);
  }
  return turns;
}

function SpeakingReview({ taskId, items }: { taskId: string; items: ReviewItem[] }) {
  const { theme } = useTheme();
  const colors = Colors[theme];
  const s = t().mockExam;
  const turns = turnsOf(items);
  return (
    <>
      {turns.map((turn, ti) => {
        const words = turn[turn.length - 1].label.startsWith('≥') ? turn[turn.length - 1] : undefined;
        const points = words ? turn.slice(0, -1) : turn;
        const first = turn[0];
        return (
          <View key={ti} testID={`mock-review-${taskId}-turn-${ti}`} style={[styles.turn, { borderColor: colors.border }]}>
            <Text style={[styles.small, { color: colors.textMuted }]}>{s.speakQuestionOf(ti + 1, turns.length)}</Text>
            <Text testID={`mock-review-${taskId}-turn-${ti}-ask`} style={[styles.line, { color: colors.text, fontWeight: fontWeight.semibold }]}>
              {first.group}
            </Text>
            <Text testID={`mock-review-${taskId}-turn-${ti}-answer`} style={[styles.small, { color: colors.text }]}>
              {s.yourAnswer}: {first.answer?.trim() || s.noAnswer}
            </Text>
            {points.map((p, pi) => (
              <Text key={pi} testID={`mock-review-${taskId}-turn-${ti}-point-${pi}`} style={[styles.small, { color: p.ok ? colors.successText : colors.dangerText }]}>
                {p.ok ? '✓' : '✗'} {p.label}
              </Text>
            ))}
            {words && (
              <Text testID={`mock-review-${taskId}-turn-${ti}-words`} style={[styles.small, { color: words.ok ? colors.successText : colors.dangerText }]}>
                {s.speakReviewWords(Number(words.given), Number(words.expected), words.ok)}
              </Text>
            )}
            {first.model ? (
              <View testID={`mock-review-${taskId}-turn-${ti}-model`} style={[styles.model, { backgroundColor: colors.card, borderColor: colors.border }]}>
                <Text style={[styles.small, { color: colors.textMuted }]}>{s.speakReviewModel}</Text>
                <Text style={[styles.line, { color: colors.text }]}>{first.model}</Text>
              </View>
            ) : null}
          </View>
        );
      })}
    </>
  );
}

export function MockReviewView({ result, onBack }: { result: MockResult; onBack: () => void }) {
  const { theme } = useTheme();
  const colors = Colors[theme];
  const s = t().mockExam;
  return (
    <ScrollView contentContainerStyle={styles.body}>
      <Text style={[styles.title, { color: colors.text }]}>{s.reviewTitle}</Text>
      {result.papers
        .filter((p) => p.tasks.length > 0)
        .map((p) => (
          <View key={p.id} style={styles.paper}>
            <Text style={[styles.paperName, { color: colors.tintText }]}>{p.name}</Text>
            {p.tasks.map((task, ti) => (
              <View key={task.taskId} style={[styles.task, { backgroundColor: colors.card, borderColor: colors.border }]}>
                <Text style={[styles.small, { color: colors.textMuted }]}>{s.taskOf(ti + 1, p.tasks.length)}</Text>
                {hasTurns(task.items) ? (
                  <SpeakingReview taskId={task.taskId} items={task.items} />
                ) : (
                  task.items.map((it, ii) => (
                    <View key={ii} testID={`mock-review-${task.taskId}-${ii}`} style={styles.item}>
                      <Text style={[styles.line, { color: colors.text }]}>
                        {it.ok ? '✓' : '✗'} {it.skill === undefined && /^\d+$/.test(it.label) ? s.mockGapLabel(Number(it.label)) : it.label}
                      </Text>
                      <Text style={[styles.small, { color: it.ok ? colors.successText : colors.dangerText }]}>
                        {s.yourAnswer}: {it.given || s.noAnswer}
                      </Text>
                      {!it.ok && (
                        <Text style={[styles.small, { color: colors.text }]}>
                          {s.correctAnswer}: {it.expected}
                        </Text>
                      )}
                    </View>
                  ))
                )}
              </View>
            ))}
          </View>
        ))}
      <ExamButton testID="mock-review-back" label={s.back} onPress={onBack} />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  body: { padding: spacing.lg, paddingBottom: FAB_CLEARANCE, gap: spacing.md },
  card: { borderRadius: radius.lg, padding: spacing.lg, gap: spacing.md },
  brutalCard: { padding: spacing.lg, gap: spacing.md },
  title: { fontSize: fontSize.xl, fontWeight: fontWeight.bold, textAlign: 'center' },
  line: { fontSize: fontSize.md, lineHeight: lineHeight.md },
  note: { fontSize: fontSize.sm, lineHeight: lineHeight.sm, textAlign: 'center' },
  small: { fontSize: fontSize.sm, lineHeight: lineHeight.sm },
  turn: { borderTopWidth: 1, paddingTop: spacing.sm, gap: spacing.xs },
  model: { borderWidth: 1, borderRadius: radius.md, padding: spacing.md, gap: spacing.xs },
  paper: { gap: spacing.sm },
  paperName: { fontSize: fontSize.lg, fontWeight: fontWeight.bold },
  task: { borderWidth: 1, borderRadius: radius.md, padding: spacing.md, gap: spacing.sm },
  item: { gap: spacing.xs },
});
