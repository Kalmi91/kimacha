import { useState, type ReactNode } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { Text } from '@/components/KText';
import RoundHeader from '@/components/RoundHeader';
import { useRouter } from 'expo-router';

import Colors from '@/constants/Colors';
import { fontSize, fontWeight, radius, spacing, tapTarget } from '@/constants/Theme';
import { getDb } from '@/lib/database';
import { findPcicItem, pcicItemsForLevel, type PcicLevel, type PcicTarget } from '@/data/pcic';
import { useLearner } from '@/lib/learner';
import { t } from '@/lib/i18n';
import { activeSourceFor, pairOf } from '@/lib/languagePair';
import { useTheme } from '@/lib/ThemeContext';
import { useBackAsksBeforeLeave } from '@/lib/useBackAsksBeforeLeave';
import { localDateString } from '@/lib/usageStats';
import { loadSrsDay } from '@/lib/learn/srsDay';
import { levelProgress } from '@/lib/pcicLevels';
import { markLooksSheetSeen } from '@/lib/looksSheet';
import { markThanksSeen } from '@/lib/thanksPopup';
import type { Sm2Card } from '@/lib/sm2';
import { Card } from '@/components/grammar/Brutal';
import LevelRow from '@/components/LevelRow';
import ScreenFeedback from '@/lib/screenFeedback';
import { FAB_CLEARANCE } from '@/components/learn/DockedAction';
import { FEEDBACK_CORNER_BELOW } from '@/components/learn/pcicStyles';
import ExamButton from '@/components/exam/ExamButton';
import ExamTypeCard from '@/components/exam/ExamTypeCard';
import PlacementQuestionCard from '@/components/exam/PlacementQuestionCard';
import { DockSlotProvider, useDockSlot } from '@/components/learn/DockSlot';
import { isRightTranslation } from '@/lib/learn/otherCardWord';
import { placementAnswer, placementAnyCorrect, placementBreakdown, placementFinish, placementStart, type PlacementState } from '@/lib/exam/placement';
import { saveKnownWords } from '@/lib/exam/placementKnown';
import { buildTypingQuestions, needsTypingRound, suggestedLevel, type PlacementTypingQuestion } from '@/lib/exam/placementTyping';
import { noteAnswer } from '@/lib/steps';
import {
  buildPlacementQuestion,
  placementLevels,
  placementPoolFor,
  placementQuestionKey,
  type PlacementPool,
  type PlacementQuestion,
} from '@/lib/exam/placementQuestions';

// The adaptive placement-test screen. The entry points are the onboarding level step and the level-picker
// sheet; the questions come right here (stepped, starting from A2, at most 24) with no feedback; at the end
// a suggested starting level is shown, which can be overridden. Correctly answered words graduate
// (lib/exam/placementKnown.ts), the level is saved by "Start at". In onboarding (no saved
// direction yet) saving also records the direction.

interface Run {
  target: PcicTarget;
  seed: number;
  pools: Partial<Record<PcicLevel, PlacementPool>>;
  placement: PlacementState;
  question?: PlacementQuestion;
  used: string[];
  correctWords: string[];
  /** The typing round (Hungarian B2/C1): the questions, and the ids typed right so far. Empty = no round. */
  typingQs: PlacementTypingQuestion[];
  typingRight: string[];
  typingDone: number;
}

function startRun(target: PcicTarget, seed: number): Run | null {
  const levels = placementLevels();
  if (levels.length === 0) return null;
  const pools: Partial<Record<PcicLevel, PlacementPool>> = {};
  for (const level of levels) pools[level] = placementPoolFor(level, target);
  const placement = placementStart(levels);
  const question = buildPlacementQuestion({
    level: placement.current,
    position: placement.blockAsked,
    target,
    pool: pools[placement.current]!,
    used: new Set(),
    seed,
  });
  return { target, seed, pools, placement: question ? placement : placementFinish(placement), question, used: [], correctWords: [], typingQs: [], typingRight: [], typingDone: 0 };
}

function LevelDots({ levels, current }: { levels: PcicLevel[]; current: PcicLevel }) {
  const { theme } = useTheme();
  const colors = Colors[theme];
  return (
    <View testID="placement-levels" style={styles.dots}>
      {levels.map((level) => (
        <View key={level} style={[styles.dot, { borderColor: colors.border, backgroundColor: level === current ? colors.tint : 'transparent' }]}>
          <Text style={[styles.dotText, { color: level === current ? colors.onTint : colors.textMuted }]}>{level}</Text>
        </View>
      ))}
    </View>
  );
}

export default function PlacementScreen() {
  const { theme } = useTheme();
  const colors = Colors[theme];
  const s = t();
  const router = useRouter();
  const learner = useLearner();
  // The typing question's Check bar docks above the keyboard (components/learn/DockSlot.tsx), as on the level exam.
  const dock = useDockSlot(colors);

  // Starts on the first render (the level data is an already-loaded module, in the web preview too, without a seed).
  const [run, setRun] = useState<Run | null>(() => startRun(learner.target, Date.now()));
  const [leaving, setLeaving] = useState(false);
  const [known, setKnown] = useState(0);
  const [cards, setCards] = useState<Sm2Card[]>([]);
  const [choosing, setChoosing] = useState(false);
  // A hardware Back on a question (multiple choice or the typing round) asks like the ✕, and Back on the question keeps
  // going where the test stood; on the result it is left to the navigator.
  const onResult = !!run && run.placement.done && !!run.placement.placed && run.typingDone >= run.typingQs.length;
  useBackAsksBeforeLeave(!!run && !onResult, setLeaving);

  const finish = async (words: string[]) => {
    const db = getDb();
    const today = localDateString();
    setKnown(await saveKnownWords(db, words, await loadSrsDay(db, today), today));
    setCards(await db.getPcicCards());
  };

  const answered = (correct: boolean) => {
    if (!run || !run.question || run.placement.done) return;
    noteAnswer('exam', `placement ${run.placement.current}/${run.question.kind}`, correct);
    const used = [...run.used, placementQuestionKey(run.question)];
    const correctWords = correct && run.question.kind === 'word' ? [...run.correctWords, run.question.itemId] : run.correctWords;
    let placement = placementAnswer(run.placement, correct);
    let question: PlacementQuestion | undefined;
    if (!placement.done) {
      question = buildPlacementQuestion({
        level: placement.current,
        position: placement.blockAsked,
        target: run.target,
        pool: run.pools[placement.current]!,
        used: new Set(used),
        seed: run.seed,
      });
      // The question pool is exhausted: gives a suggestion from the measurement so far.
      if (!question) placement = placementFinish(placement);
    }
    // A learner placed at Hungarian B2/C1 types five words before the result; finish() then runs after the last one.
    const typingQs =
      placement.done && placement.placed && needsTypingRound(run.target, placement.placed)
        ? buildTypingQuestions({ level: placement.placed, target: run.target, pool: run.pools[placement.placed]!, used: new Set(used), seed: run.seed })
        : [];
    setRun({ ...run, placement, question, used, correctWords, typingQs });
    if (placement.done && typingQs.length === 0) finish(correctWords);
  };

  const typed = (correct: boolean) => {
    if (!run) return;
    const q = run.typingQs[run.typingDone];
    if (!q) return;
    const typingRight = correct ? [...run.typingRight, q.itemId] : run.typingRight;
    const typingDone = run.typingDone + 1;
    setRun({ ...run, typingRight, typingDone });
    if (typingDone >= run.typingQs.length) finish([...run.correctWords, ...typingRight]);
  };

  const again = () => {
    setChoosing(false);
    setKnown(0);
    setRun(startRun(learner.target, Date.now()));
  };

  // Saves the suggested or manually chosen level. In onboarding (no saved direction yet)
  // it also records the direction and moves on to the tabs; coming from the level-picker sheet it steps back to the learner tab.
  const chooseLevel = async (level: PcicLevel) => {
    const { onboarded, target } = await learner.refresh(['direction']);
    if (!onboarded) {
      await learner.setOnboarding(activeSourceFor(target), target);
      await learner.setLevel(level);
      markThanksSeen();
      markLooksSheetSeen();
      router.replace('/(tabs)');
      return;
    }
    await learner.setLevel(level);
    router.back();
  };

  // The 💬 button is on every part of the placement test; `part` tells the Feedback sheet
  // exactly which part it is about (placement:<part>).
  const fbTarget = run?.target ?? learner.target;
  const pair = pairOf(fbTarget, learner.source ?? activeSourceFor(fbTarget));
  const shell = (children: ReactNode, part?: string) => (
    <View style={[styles.screen, !!part && { paddingTop: FEEDBACK_CORNER_BELOW }, { backgroundColor: colors.background }]}>
      {children}
      {part ? <ScreenFeedback level={run?.placement.current ?? 'A1'} languagePair={pair} currentCard={`placement:${part}`} /> : null}
    </View>
  );

  if (run === null) {
    return shell(
      <View style={styles.body}>
        <Card classicStyle={styles.card} boxStyle={styles.brutalCard}>
          <Text style={[styles.line, { color: colors.textMuted }]}>{s.placement.emptyBody}</Text>
        </Card>
        <ExamButton testID="placement-back" label={s.exam.back} onPress={() => router.back()} />
      </View>,
      'empty',
    );
  }

  const { placement } = run;
  const typing = run.typingQs.length > 0 ? { correct: run.typingRight.length, asked: run.typingQs.length } : undefined;
  const typingActive = !!typing && run.typingDone < run.typingQs.length;

  if (placement.done && placement.placed && !typingActive) {
    const levelLabels: Record<PcicLevel, string> = {
      A1: s.pcic.levelBeginner,
      A2: s.pcic.levelElementary,
      B1: s.pcic.levelIntermediate,
      B2: s.pcic.levelUpperIntermediate,
      C1: s.pcic.levelAdvanced,
    };
    const placed = placement.placed;
    const suggested = suggestedLevel(placement.levels, placed, typing);
    const typingFailed = !!typing && suggested !== placed;
    const lower = placement.levels[placement.levels.indexOf(placed) - 1];
    return shell(
      <ScrollView contentContainerStyle={styles.body}>
        <Card classicStyle={styles.card} boxStyle={styles.brutalCard}>
          <Text testID="placement-result" style={[styles.title, { color: colors.text }]}>
            {s.placement.suggestedStart(suggested)}
          </Text>
          <Text testID="placement-breakdown" style={[styles.line, { color: colors.text }]}>
            {[
              ...placementBreakdown(placement).map((b) => s.placement.levelScore(b.level, b.correct, b.asked)),
              ...(typing ? [s.placement.typingScore(typing.correct, typing.asked)] : []),
            ].join(', ')}
          </Text>
          <Text style={[styles.line, { color: colors.textMuted }]}>{s.placement.levelNote[suggested]}</Text>
          {typingFailed && <Text testID="placement-typing-note" style={[styles.line, { color: colors.textMuted }]}>{s.placement.typingNote(placed, suggested)}</Text>}
          {known > 0 && <Text testID="placement-known" style={[styles.line, { color: colors.textMuted }]}>{s.placement.knownWords(known)}</Text>}
        </Card>
        <ExamButton testID="placement-start" label={s.placement.startAt(suggested)} onPress={() => chooseLevel(suggested)} />
        {typingFailed && <ExamButton testID="placement-start-placed" secondary label={s.placement.startAt(placed)} onPress={() => chooseLevel(placed)} />}
        {lower && !typingFailed && <ExamButton testID="placement-lower" secondary label={s.placement.startLower(lower)} onPress={() => chooseLevel(lower)} />}
        <ExamButton testID="placement-choose" secondary label={s.placement.chooseOther} onPress={() => setChoosing(!choosing)} />
        {choosing &&
          placement.levels.map((level) => {
            const total = pcicItemsForLevel(level).length;
            return (
              <LevelRow
                key={level}
                level={level}
                label={levelLabels[level]}
                introduced={levelProgress(cards, level, total).introduced}
                total={total}
                active={level === suggested}
                colors={colors}
                onPress={() => chooseLevel(level)}
              />
            );
          })}
        <ExamButton testID="placement-again" secondary label={s.placement.again} onPress={again} />
      </ScrollView>,
      'result',
    );
  }

  if (leaving) {
    return shell(
      <View style={styles.body}>
        <Card classicStyle={styles.card} boxStyle={styles.brutalCard}>
          <Text style={[styles.title, { color: colors.text }]}>{s.placement.leaveTitle}</Text>
          <Text style={[styles.line, { color: colors.textMuted }]}>{s.placement.leaveBody}</Text>
        </Card>
        <ExamButton testID="placement-leave" label={s.exam.leave} onPress={() => router.back()} />
        <ExamButton testID="placement-keep-going" secondary label={s.exam.keepGoing} onPress={() => setLeaving(false)} />
      </View>,
      'leave',
    );
  }

  if (typingActive) {
    const tq = run.typingQs[run.typingDone];
    return shell(
      <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <RoundHeader
          onExit={() => setLeaving(true)}
          exitTestID="placement-close"
          exitLabel={s.placement.leaveTitle}
          xp={false}
          center={
            <Text testID="placement-counter" style={[styles.counter, { color: colors.textMuted }]}>
              {s.placement.question(placement.asked + 1 + run.typingDone)}
            </Text>
          }
          level={placement.current}
          languagePair={pair}
          currentCard={`placement:t${run.typingDone + 1}:word`}
        />
        <LevelDots levels={placement.levels} current={placement.current} />
        <DockSlotProvider host={dock}>
          <ExamTypeCard
            key={run.typingDone}
            prompt={tq.prompt}
            hint={tq.hint}
            answer={tq.answer}
            alsoRight={(text) => {
              const card = findPcicItem(tq.itemId);
              return !!card && isRightTranslation(text, card, activeSourceFor(run.target), run.target, learner.strictAccents);
            }}
            sentence={false}
            targetLang={run.target}
            strictAccents={learner.strictAccents}
            instant
            onDone={typed}
          />
        </DockSlotProvider>
        {dock.node}
      </KeyboardAvoidingView>,
      undefined,
    );
  }

  const q = run.question;
  return shell(
    <View style={styles.flex}>
      <RoundHeader
        onExit={() => setLeaving(true)}
        exitTestID="placement-close"
        exitLabel={s.placement.leaveTitle}
        xp={false}
        center={
          <Text testID="placement-counter" style={[styles.counter, { color: colors.textMuted }]}>
            {s.placement.question(placement.asked + 1)}
          </Text>
        }
        level={placement.current}
        languagePair={pair}
        currentCard={`placement:${q ? `q${placement.asked + 1}:${q.kind}` : `q${placement.asked + 1}`}`}
      />
      <LevelDots levels={placement.levels} current={placement.current} />
      {q && (
        <PlacementQuestionCard
          key={placement.asked}
          heading={q.kind === 'gap' ? s.exam.chooseGap : undefined}
          text={q.kind === 'word' ? s.placement.wordQuestion(q.word) : q.sentence}
          options={q.options}
          correctIndex={q.correctIndex}
          onDone={answered}
          footer={
            placementAnyCorrect(placement) ? undefined : (
              <Pressable testID="placement-beginner" accessibilityRole="button" onPress={() => chooseLevel(placement.levels[0])} style={styles.beginner}>
                <Text style={[styles.beginnerText, { color: colors.textMuted }]}>{s.placement.beginner(placement.levels[0])}</Text>
              </Pressable>
            )
          }
        />
      )}
    </View>,
    undefined,
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, paddingTop: spacing.xl },
  flex: { flex: 1 },
  body: { padding: spacing.lg, paddingBottom: FAB_CLEARANCE, gap: spacing.md },
  card: { borderRadius: radius.lg, padding: spacing.lg, gap: spacing.md },
  brutalCard: { padding: spacing.lg, gap: spacing.md },
  title: { fontSize: fontSize.xl, fontWeight: fontWeight.bold, textAlign: 'center' },
  line: { fontSize: fontSize.md, textAlign: 'center' },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: spacing.lg },
  close: { fontSize: fontSize.xl, fontWeight: fontWeight.bold },
  closeSpacer: { width: fontSize.xl },
  counter: { fontSize: fontSize.sm },
  dots: { flexDirection: 'row', justifyContent: 'center', gap: spacing.sm, marginTop: spacing.sm },
  dot: { minWidth: 44, alignItems: 'center', borderRadius: radius.full, borderWidth: 1, paddingVertical: spacing.xs, paddingHorizontal: spacing.md },
  dotText: { fontSize: fontSize.sm, fontWeight: fontWeight.semibold },
  beginner: { minHeight: tapTarget, alignItems: 'center', justifyContent: 'center' },
  beginnerText: { fontSize: fontSize.sm, textDecorationLine: 'underline' },
});
