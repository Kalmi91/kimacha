import { useEffect, useRef, useState, type ReactNode } from 'react';
import LoadingCat from '@/components/LoadingCat';
import RoundHeader from '@/components/RoundHeader';
import { awardXpThen } from '@/lib/xpAward';
import { KeyboardAvoidingView, Platform, StyleSheet, View } from 'react-native';
import { Text } from '@/components/KText';

import Colors from '@/constants/Colors';
import { fontSize, fontWeight, radius, spacing } from '@/constants/Theme';
import { useLearner } from '@/lib/learner';
import { examPassed } from '@/lib/exam/score';
import { t } from '@/lib/i18n';
import type { GrammarTopicData } from '@/lib/games/content';
import {
  LESSON_TEST_PASS_PCT,
  askedAfterTest,
  buildLessonTest,
  mergeLessonTestResult,
  type LessonTestQuestion,
  type LessonTestResult,
} from '@/lib/grammar/lessonTest';
import { useTheme } from '@/lib/ThemeContext';
import { localDateString } from '@/lib/usageStats';
import { Card } from '@/components/grammar/Brutal';
import ResultBadge from '@/components/ResultBadge';
import ExamButton from '@/components/exam/ExamButton';
import type { LookedUp } from '@/components/exam/ExamTypeCard';
import TestQuestionView from '@/components/grammar/TestQuestionView';
import LevelTestFeedback from '@/components/grammar/LevelTestFeedback';
import { DockSlotProvider, useDockSlot } from '@/components/learn/DockSlot';
import { FAB_CLEARANCE } from '@/components/learn/DockedAction';
import { FEEDBACK_CORNER_BELOW } from '@/components/learn/pcicStyles';
import ScreenFeedback from '@/lib/screenFeedback';
import GrammarResult from '@/components/grammar/GrammarResult';
import { useBackAsksBeforeLeave } from '@/lib/useBackAsksBeforeLeave';
import { noteQuestion } from '@/lib/stepDetail';

// the end-of-lesson test screen of a grammar lesson. There is no intro
// (under the lesson's done-page button it says "10 questions, pass 80%"): questions (no lives;
// after every answer the shared feedback box shows (right or wrong, as in the small test), Next moves on) ->
// result (the missed items with the right answer and the lesson's explanation). A fail does not
// lock anything, a retry draws new items. Saving is done by the parent (`onSave`).

type Phase = 'running' | 'leaving' | 'result';
type Answered = { q: LessonTestQuestion; correct: boolean };

interface Summary {
  correct: number;
  total: number;
  pct: number;
  passed: boolean;
  missed: LessonTestQuestion['review'][];
}

interface Props {
  lesson: GrammarTopicData;
  topicId: string;
  learnedLang: string;
  contentLang: string;
  /** The user's level: the 💬 (FeedbackModal) writes this into the Feedback sheet. */
  level: string;
  /** The previous saved result (missed items move to the front, the best score is kept). */
  previous: LessonTestResult | null;
  onSave: (result: LessonTestResult) => void;
  /** Back to the grammar part (the lesson test is started from the lesson page, so there is no "next topic" here). */
  onBackToSyllabus: () => void;
  /** After confirming the ✕: back to the lesson, without saving. */
  onLeave: () => void;
}

export default function LessonTest({
  lesson,
  topicId,
  learnedLang,
  contentLang,
  level,
  previous,
  onSave,
  onBackToSyllabus,
  onLeave,
}: Props) {
  const { theme } = useTheme();
  const colors = Colors[theme];
  const s = t();
  // the Check / Next bar of a typed question docks above the keyboard (components/learn/DockSlot.tsx).
  const dock = useDockSlot(colors);

  // The draw: the questions, the items asked so far (retry: new items to the front) and the last
  // attempt's missed items (the next attempt pulls these to the front).
  const deal = (missed: ReadonlySet<string>, used: ReadonlySet<string>) => {
    const qs = buildLessonTest(lesson, {
      seed: Date.now(),
      learnedLang,
      contentLang,
      missedBefore: missed,
      avoid: used,
    });
    return { questions: qs, used: new Set([...used, ...qs.map((q) => q.id)]), missed };
  };

  const { strictAccents, refresh } = useLearner();
  // the question view waits for the accent setting to be read (a failed read keeps the stored value).
  const [strictReady, setStrictReady] = useState(false);
  const [phase, setPhase] = useState<Phase>('running');
  const [dealt, setDealt] = useState(() => {
    // the questions of the earlier tests are avoided until every one was asked; the missed ones still come first
    const missed = new Set(previous?.missed ?? []);
    return deal(missed, new Set((previous?.asked ?? []).filter((id) => !missed.has(id))));
  });
  const questions = dealt.questions;
  const [index, setIndex] = useState(0);
  // the XP the last right answer gave (FB591); the chip fades it
  const [, setEarned] = useState(0);
  const [answers, setAnswers] = useState<Answered[]>([]);
  const [summary, setSummary] = useState<Summary | null>(null);
  // the answer just given: the shared feedback shows until Next (then the answer is counted)
  const [shown, setShown] = useState<{ ok: boolean; given?: string; lookedUp?: LookedUp } | null>(null);
  // A hardware Back on a question asks like the ✕, and Back on the question keeps going where the test stood (the
  // answers given so far count); on the result it is left to the navigator.
  useBackAsksBeforeLeave(phase !== 'result' && strictReady && questions.length > 0, (update) =>
    setPhase((p) => (p === 'result' ? p : update(p === 'leaving') ? 'leaving' : 'running'))
  );

  useEffect(() => {
    let alive = true;
    refresh(['strictAccents'])
      .catch(() => {})
      .then(() => alive && setStrictReady(true));
    return () => {
      alive = false;
    };
  }, [refresh]);

  const finish = (all: Answered[]) => {
    const correct = all.filter((a) => a.correct).length;
    const total = all.length;
    const missedQs = all.filter((a) => !a.correct).map((a) => a.q);
    const asked = askedAfterTest(lesson, [...(previous?.asked ?? []), ...dealt.used], questions.map((q) => q.id), learnedLang, contentLang);
    setDealt((d) => ({ ...d, missed: new Set(missedQs.map((q) => q.id)), used: new Set(asked) }));
    const merged = mergeLessonTestResult(previous, correct, total, localDateString(), missedQs.map((q) => q.id));
    onSave({ ...merged, asked });
    setSummary({
      correct,
      total,
      pct: merged.last,
      passed: examPassed(correct, total),
      missed: missedQs.map((q) => q.review),
    });
    setPhase('result');
  };

  // the XP of a right answer is awarded at answer time (as before the shared feedback); Next only counts the answer
  const onAnswer = (ok: boolean, given?: string, lookedUp?: LookedUp) => {
    setEarned(0);
    noteQuestion(topicId, questions[index], ok, learnedLang, given, lookedUp);
    if (ok) awardXpThen('grammar', questions[index].id, setEarned);
    setShown({ ok, given, lookedUp });
  };

  // Next counts an answer once: a double tap (same round and question) is ignored
  const counted = useRef('');
  const round = useRef(0);
  const answered = (correct: boolean) => {
    const key = `${round.current}:${index}`;
    if (counted.current === key) return;
    counted.current = key;
    setShown(null);
    const all = [...answers, { q: questions[index], correct }];
    setAnswers(all);
    if (index + 1 >= questions.length) finish(all);
    else setIndex(index + 1);
  };

  const retry = () => {
    round.current += 1;
    setDealt((d) => deal(d.missed, d.used));
    setIndex(0);
    setAnswers([]);
    setShown(null);
    setSummary(null);
    setPhase('running');
  };

  // the 💬 is on every part of the lesson test; `part` tells the Feedback sheet exactly which
  // part it is about (grammar:<lesson>:lessontest:<part>). On a typed question the 💬 sits above the docked bar.
  const shell = (children: ReactNode, part?: string, bottomOffset?: number) => (
    <View style={[styles.screen, !!part && { paddingTop: FEEDBACK_CORNER_BELOW }, { backgroundColor: colors.background }]}>
      {children}
      {part ? (
        <ScreenFeedback
          level={level}
          languagePair={`${contentLang}→${learnedLang}`}
          currentCard={`grammar:${topicId}:lessontest:${part}`}
        />
      ) : null}
    </View>
  );

  if (phase === 'result' && summary) {
    return shell(
      <GrammarResult
        correct={summary.correct}
        total={summary.total}
        scoreTestID="lesson-test-score"
        misses={summary.missed.map((m) => ({ prompt: m.question, given: null, correct: m.answer }))}
        onRetake={retry}
        onBack={onBackToSyllabus}
        retakeTestID="lesson-test-retry"
        backTestID="lesson-test-back-syllabus"
      >
        <ResultBadge
          verdict
          testID="lesson-test-verdict"
          correct={summary.passed}
          label={summary.passed ? s.lessonTest.verdictPassed : s.exam.notYet}
        />
        {!summary.passed && <Text style={[styles.line, { color: colors.textMuted }]}>{s.exam.needPass(LESSON_TEST_PASS_PCT)}</Text>}
      </GrammarResult>,
      'result'
    );
  }

  const leaveBody = (
    <View style={styles.body}>
      <Card classicStyle={styles.card} boxStyle={styles.brutalCard}>
        <Text style={[styles.title, { color: colors.text }]}>{s.lessonTest.leaveTitle}</Text>
        <Text style={[styles.line, { color: colors.textMuted }]}>{s.exam.leaveBody}</Text>
      </Card>
      <ExamButton testID="lesson-test-leave" label={s.exam.leave} onPress={onLeave} />
      <ExamButton testID="lesson-test-keep-going" secondary label={s.exam.keepGoing} onPress={() => setPhase('running')} />
    </View>
  );

  if (!strictReady || questions.length === 0) {
    if (phase === 'leaving') return shell(leaveBody, 'leave');
    return shell(<LoadingCat style={styles.centered} />);
  }

  // The leave question lies over the question view, which stays mounted under it (a half-typed answer survives "Keep going").
  return shell(
    <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <RoundHeader
        onExit={() => setPhase('leaving')}
        exitTestID="lesson-test-close"
        exitLabel={s.lessonTest.leaveTitle}
        progress={{ done: index, total: questions.length }}
        progressTestID="lesson-test-progress"
        center={
          <Text testID="lesson-test-counter" style={[styles.counter, { color: colors.textMuted }]}>
            {s.exam.question(index + 1, questions.length)}
          </Text>
        }
        level={level}
        languagePair={`${contentLang}→${learnedLang}`}
        currentCard={`grammar:${topicId}:lessontest:q${index + 1}:${questions[index]?.id ?? ''}`}
      />
      <DockSlotProvider host={dock}>
        {questions[index] && shown ? (
          <LevelTestFeedback q={questions[index]} ok={shown.ok} given={shown.given} lookedUp={shown.lookedUp} onNext={() => answered(shown.ok)} />
        ) : questions[index] ? (
          <TestQuestionView
            key={`${topicId}:${index}:${questions[index].id}`}
            q={questions[index]}
            learnedLang={learnedLang}
            strictAccents={strictAccents}
            instant
            matchAtOnce
            onDone={onAnswer}
          />
        ) : null}
      </DockSlotProvider>
      {dock.node}
      {phase === 'leaving' ? (
        <View accessibilityViewIsModal style={[StyleSheet.absoluteFill, styles.leaveOverlay, { backgroundColor: colors.background }]}>
          {leaveBody}
        </View>
      ) : null}
    </KeyboardAvoidingView>,
    phase === 'leaving' ? 'leave' : undefined,
    dock.bottomOffset
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, paddingTop: spacing.xl },
  flex: { flex: 1 },
  centered: { flex: 1 },
  leaveOverlay: { paddingTop: spacing.xl, zIndex: 200 },
  body: { padding: spacing.lg, paddingBottom: FAB_CLEARANCE, gap: spacing.md },
  card: { borderRadius: radius.lg, padding: spacing.lg, gap: spacing.md },
  brutalCard: { padding: spacing.lg, gap: spacing.md },
  title: { fontSize: fontSize.xl, fontWeight: fontWeight.bold, textAlign: 'center' },
  line: { fontSize: fontSize.md, textAlign: 'center' },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: spacing.lg },
  close: { fontSize: fontSize.xl, fontWeight: fontWeight.bold },
  closeSpacer: { width: fontSize.xl },
  counter: { fontSize: fontSize.sm },
  track: { height: 8, borderRadius: radius.xs, marginHorizontal: spacing.lg, marginTop: spacing.sm, overflow: 'hidden' },
  fill: { height: '100%', borderRadius: radius.xs },
  brutalProgress: { marginHorizontal: spacing.lg, marginTop: spacing.sm },
});
