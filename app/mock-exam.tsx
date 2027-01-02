import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { ActivityIndicator, AppState, BackHandler, KeyboardAvoidingView, Platform, ScrollView, StyleSheet, View } from 'react-native';
import { Text } from '@/components/KText';
import { useLocalSearchParams, useRouter } from 'expo-router';

import Colors from '@/constants/Colors';
import { fontSize, fontWeight, radius, spacing } from '@/constants/Theme';
import { getDb } from '@/lib/database';
import { useLearner } from '@/lib/learner';
import { PCIC_LEVELS, pcicItemsForLevel } from '@/data/pcic';
import { t } from '@/lib/i18n';
import { keyboardDismissOnDrag } from '@/lib/keyboardTap';
import { pairOf } from '@/lib/languagePair';
import { speechLang } from '@/lib/languages';
import { hasVoiceFor, loadVoices, stop as stopSpeaking } from '@/lib/speech';
import { useTheme } from '@/lib/ThemeContext';
import { localDateString } from '@/lib/usageStats';
import { useSingleFlight } from '@/lib/useSingleFlight';
import { Card } from '@/components/grammar/Brutal';
import ExamButton from '@/components/exam/ExamButton';
import ExamDockAction from '@/components/exam/ExamDockAction';
import ScreenFeedback from '@/lib/screenFeedback';
import TroubleCat from '@/components/TroubleCat';
import RoundHeader from '@/components/RoundHeader';
import { FEEDBACK_CORNER_BELOW, FEEDBACK_CORNER_CLEAR } from '@/components/learn/pcicStyles';
import { FAB_CLEARANCE } from '@/components/learn/DockedAction';
import { DockSlotProvider, useDockSlot } from '@/components/learn/DockSlot';
import { useDockLift } from '@/components/learn/useDockLift';
import MockTaskCard from '@/components/exam/MockTaskCard';
import { MockResultView, MockReviewView } from '@/components/exam/MockResultView';
import { mockAvailable, mockIsFullLength, MOCK_LEVELS } from '@/lib/exam/mock/blueprint';
import { buildMockExam, mockExamSignature } from '@/lib/exam/mock/build';
import { buildGlossaryIndex, mockGlossary } from '@/lib/exam/mock/glossary';
import { buildLexicon } from '@/lib/exam/mock/writing';
import { mockExamAnswers } from '@/lib/exam/mock/evidence';
import { mockWordAnswers } from '@/lib/exam/mock/wordAnswers';
import { recordWordAnswer } from '@/lib/missedWords';
import { followedChoice, scoreMockExam, type MockResult } from '@/lib/exam/mock/score';
import { mergeExamAnswers } from '@/lib/grammar/examEvidence';
import { GRAMMAR_RANDOM_KEY, evidenceFromRows } from '@/lib/grammar/randomRound';
import {
  CLOCK_WARNING_SECONDS,
  clearMockSession,
  formatClock,
  readMockOverview,
  resumedStart,
  saveMockLast,
  saveMockSession,
  secondsLeft,
  type MockOpenPaper,
  type MockSession,
} from '@/lib/exam/mock/session';
import type { MockAnswers, MockExam, MockLevel, MockTarget, MockTaskAnswer } from '@/lib/exam/mock/types';
import { isExamLearned } from '@/lib/exam/unlock';
import { noteAnswer, noteFinish } from '@/lib/steps';

// The mock-exam screen, laid out like the official exam. Intro -> per paper: paper intro, clock,
// tasks (no immediate feedback) -> result (per group: 30 / 50) -> review. The oral part is a paper of
// speaking tasks like the others (the placeholder phase is the reserve for an empty file; a speaking task's
// preparation time stops the clock). Saved per paper, and the paper left midway (the learner leaves, or the app goes
// to the background) with its task, answers and remaining time; resuming continues there (feedback row 492).
// State: lib/exam/mock/session.ts, task set: lib/exam/mock/build.ts.

type Phase = 'loading' | 'unavailable' | 'empty' | 'intro' | 'paperIntro' | 'task' | 'speaking' | 'result' | 'review';

export default function MockExamScreen() {
  const { theme } = useTheme();
  const colors = Colors[theme];
  const s = t().mockExam;
  // The task's primary button (Next / Finish; the speaking task's own) docks at the bottom (components/learn/DockSlot.tsx).
  const dock = useDockSlot(colors);
  // The Android window does not resize for the keyboard (edge-to-edge), so the scroller would run on under it: what is typed would sit
  // behind the keyboard or the docked bar, and the system would not scroll to it. It ends above the docked bar, or above the keyboard.
  const { dockLift, kbHeight } = useDockLift();
  const scrollRef = useRef<ScrollView>(null);
  const router = useRouter();
  const params = useLocalSearchParams<{ level?: string }>();

  const [phase, setPhase] = useState<Phase>('loading');
  const [target, setTarget] = useState<MockTarget>('es');
  // The learner's own language: the glossary of a hu exam gives the meanings in it.
  const [source, setSource] = useState<string | null>(null);
  const [level, setLevel] = useState<MockLevel>('A1');
  const [exam, setExam] = useState<MockExam | null>(null);
  const [learned, setLearned] = useState<ReadonlySet<string>>(new Set());
  // The known words of the target language, for the sense check of the writing task (lib/exam/mock/writing.ts).
  const [lexicon, setLexicon] = useState<ReadonlySet<string> | undefined>(undefined);
  const [saved, setSaved] = useState<MockSession | null>(null);
  // The paper left midway, taken from the save on resume: starting that paper continues at its task and remaining time.
  const [openPaper, setOpenPaper] = useState<MockOpenPaper | null>(null);
  const [canSpeak, setCanSpeak] = useState(true);
  const [paperIdx, setPaperIdx] = useState(0);
  const [taskIdx, setTaskIdx] = useState(0);
  const [answers, setAnswers] = useState<MockAnswers>({});
  const [done, setDone] = useState<string[]>([]);
  const [startedAt, setStartedAt] = useState(0);
  const [now, setNow] = useState(0);
  // While a speaking task is in its preparation time the clock stands still: `pausedAt` is when it stopped, and the time it stood
  // still is cut out of the clock (startedAt moves on) when the preparation ends.
  const [pausedAt, setPausedAt] = useState<number | null>(null);
  const pausedAtRef = useRef<number | null>(null);
  const [timedOut, setTimedOut] = useState(false);
  const [result, setResult] = useState<MockResult | null>(null);
  const [grammarMissed, setGrammarMissed] = useState(false);
  const [leaving, setLeaving] = useState(false);
  const runOnce = useSingleFlight();
  const { refresh } = useLearner();
  const [closeError, setCloseError] = useState(false);

  // --- Loading: direction, level words, learned words (for the glossary), saved exam.
  useEffect(() => {
    let alive = true;
    (async () => {
      const db = getDb();
      const { target: tgt, source: src } = await refresh(['direction']);
      const lvl = params.level ?? '';
      // A level with no written papers (hu B2 / C1 until they are authored) is the same screen as an unknown level.
      if (!mockAvailable(tgt, lvl)) {
        if (alive) setPhase('unavailable');
        return;
      }
      const [cards, overview] = await Promise.all([db.getPcicCards(), readMockOverview(db, tgt, MOCK_LEVELS[tgt])]);
      await loadVoices();
      if (!alive) return;
      const items = pcicItemsForLevel(lvl);
      const fresh = () => buildMockExam({ target: tgt, source: src, level: lvl, items, seed: Date.now() });
      // A saved exam can only be resumed if the same task set can be rebuilt from its seed.
      const session = overview[lvl]?.session ?? null;
      const rebuilt = session ? buildMockExam({ target: tgt, source: src, level: lvl, items, seed: session.seed }) : null;
      const resumable = session && rebuilt && mockExamSignature(rebuilt) === session.sig ? session : null;
      const built = resumable ? rebuilt! : fresh();
      setTarget(tgt);
      setLevel(lvl);
      setLearned(new Set(cards.filter(isExamLearned).map((c) => c.itemId)));
      // No dictionary check for hu and de: a Hungarian word has too many inflected forms and a German text too many compounds for a word list (the other sense checks stay).
      setLexicon(tgt === 'hu' || tgt === 'de' ? undefined : buildLexicon(PCIC_LEVELS.flatMap((l) => pcicItemsForLevel(l)), tgt));
      setSource(src);
      setCanSpeak(hasVoiceFor(speechLang(tgt)));
      setSaved(resumable);
      setExam(built);
      setPhase(built.papers.every((p) => p.tasks.length === 0) ? 'empty' : 'intro');
    })();
    return () => {
      alive = false;
      stopSpeaking();
    };
  }, [params.level, refresh]);

  const glossaryIndex = useMemo(() => buildGlossaryIndex(pcicItemsForLevel(level), target, source), [level, target, source]);
  const paper = exam?.papers[paperIdx];
  const task = paper?.tasks[taskIdx];
  const left = paper ? secondsLeft(startedAt, paper.minutes, pausedAt ?? now) : 0;

  // --- Clock: runs per paper; computed from a timestamp, the per-second tick only refreshes the screen.
  useEffect(() => {
    if (phase !== 'task' || pausedAt !== null) return;
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, [phase, paperIdx, pausedAt]);

  const holdClock = (hold: boolean) => {
    if (hold) {
      if (pausedAtRef.current !== null) return;
      pausedAtRef.current = Date.now();
      setPausedAt(pausedAtRef.current);
      return;
    }
    const since = pausedAtRef.current;
    if (since === null) return;
    const resumed = Date.now();
    pausedAtRef.current = null;
    setStartedAt((t0) => t0 + (resumed - since));
    setNow(resumed);
    setPausedAt(null);
  };

  const finish = async (all: MockAnswers, ex: MockExam) => {
    const res = scoreMockExam(ex, all, { lexicon });
    const db = getDb();
    await saveMockLast(db, target, level, res, localDateString());
    // The tagged gaps are test evidence of their grammar topics (the ids keep a retried paper close from doubling it).
    const graded = mockExamAnswers(ex, res, all);
    const merged = mergeExamAnswers(evidenceFromRows(await db.getGameProgress(GRAMMAR_RANDOM_KEY)), graded, localDateString());
    for (const topic of merged.touched) await db.setGameProgress(GRAMMAR_RANDOM_KEY, topic, 'evidence', merged.evidence.get(topic));
    await clearMockSession(db, target, level);
    // The answered gap words count toward "My mistakes" (recordWordAnswer never throws).
    for (const w of mockWordAnswers(ex, res, all)) await recordWordAnswer(w.itemId, w.knew, pairOf(target));
    setSaved(null);
    noteFinish();
    for (const a of graded) noteAnswer('exam', `mock ${level}/${a.id}`, a.ok);
    setGrammarMissed(graded.some((a) => !a.ok));
    setResult(res);
    setPhase('result');
  };

  // Closing a paper (the learner finished it, or the clock ran out): its answers are saved, then the next one follows.
  const closePaper = async (byClock: boolean) => {
    if (!exam || !paper) return;
    // A failing save leaves the paper open and shows an error with a retry button; the guard is released either way.
    await runOnce(async () => {
      stopSpeaking();
      setLeaving(false);
      if (byClock) setTimedOut(true);
      setCloseError(false);
      const nextDone = [...done, paper.id];
      setDone(nextDone);
      try {
        if (paperIdx + 1 >= exam.papers.length) {
          await finish(answers, exam);
        } else {
          await saveMockSession(getDb(), target, level, { seed: exam.seed, sig: mockExamSignature(exam), done: nextDone, answers });
          setPaperIdx(paperIdx + 1);
          setTaskIdx(0);
          setPhase('paperIntro');
        }
      } catch {
        setDone(done);
        setCloseError(true);
      }
    });
  };

  // An expiring clock closes the paper from the latest state (the effect calls the rendered closePaper).
  const closeRef = useRef(closePaper);
  useEffect(() => {
    closeRef.current = closePaper;
  });
  useEffect(() => {
    if (phase === 'task' && left <= 0) void closeRef.current(true);
  }, [phase, left]);

  // The paper left midway (the learner leaves, or the app goes to the background and may be closed there) is saved with
  // its task, the answers given and the seconds left. Only the paper's state is written. A failed write keeps the old save.
  const saveOpenPaper = () => {
    if (phase !== 'task' || !exam || !paper || done.includes(paper.id)) return Promise.resolve();
    const open: MockOpenPaper = { paper: paper.id, task: taskIdx, secondsLeft: secondsLeft(startedAt, paper.minutes, pausedAtRef.current ?? Date.now()) };
    return saveMockSession(getDb(), target, level, { seed: exam.seed, sig: mockExamSignature(exam), done, answers, open }).catch(() => undefined);
  };
  const saveOpenRef = useRef(saveOpenPaper);
  useEffect(() => {
    saveOpenRef.current = saveOpenPaper;
  });
  useEffect(() => {
    const sub = AppState.addEventListener('change', (state) => {
      if (state !== 'active') void saveOpenRef.current();
    });
    return () => sub.remove();
  }, []);

  // Android's hardware Back on a task does what the ✕ does: it asks before leaving, and Back on that question keeps going.
  // Elsewhere (paper intro, result) it is left to the navigator.
  const backRef = useRef<() => boolean>(() => false);
  useEffect(() => {
    backRef.current = () => {
      if (phase !== 'task' || !task || closeError) return false;
      setLeaving((l) => !l);
      return true;
    };
  });
  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => backRef.current());
    return () => sub.remove();
  }, []);

  const startPaper = () => {
    if (!paper) return;
    if (paper.placeholder) {
      setPhase('speaking');
      return;
    }
    if (paper.tasks.length === 0) {
      void closePaper(false);
      return;
    }
    const t0 = Date.now();
    // The paper left midway continues at its task with the seconds it had left: the clock did not run outside the exam.
    const from = openPaper?.paper === paper.id ? openPaper : null;
    setOpenPaper(null);
    pausedAtRef.current = null;
    setPausedAt(null);
    setStartedAt(from ? resumedStart(paper.minutes, from.secondsLeft, t0) : t0);
    setNow(t0);
    setTaskIdx(from ? Math.min(from.task, paper.tasks.length - 1) : 0);
    setPhase('task');
  };

  const nextTask = () => {
    stopSpeaking();
    if (paper && taskIdx + 1 < paper.tasks.length) setTaskIdx(taskIdx + 1);
    else void closePaper(false);
  };

  const onAnswer = (taskId: string, key: string, value: string | number | boolean | null) => {
    setAnswers((prev) => ({ ...prev, [taskId]: { ...(prev[taskId] ?? {}), [key]: value } as MockTaskAnswer }));
  };

  const resetRun = (ex: MockExam) => {
    setExam(ex);
    setAnswers({});
    setDone([]);
    setTimedOut(false);
    setResult(null);
    setGrammarMissed(false);
    setPaperIdx(0);
    setTaskIdx(0);
    setOpenPaper(null);
  };

  const rebuild = () => buildMockExam({ target, source, level, items: pcicItemsForLevel(level), seed: Date.now() });

  const begin = () => {
    resetRun(exam!);
    setPaperIdx(0);
    setPhase('paperIntro');
  };

  const resume = () => {
    if (!exam || !saved) return;
    setAnswers(saved.answers);
    setDone(saved.done);
    setTimedOut(false);
    const idx = Math.max(0, exam.papers.findIndex((p) => !saved.done.includes(p.id)));
    setPaperIdx(idx);
    setTaskIdx(0);
    setOpenPaper(saved.open && saved.open.paper === exam.papers[idx]?.id ? saved.open : null);
    setPhase('paperIntro');
  };

  const startOver = async () => {
    await clearMockSession(getDb(), target, level);
    setSaved(null);
    resetRun(rebuild());
    setPhase('paperIntro');
  };

  const retry = () => {
    setSaved(null);
    resetRun(rebuild());
    setPhase('intro');
  };

  // The 💬 button is on every part of the mock exam; `part` tells the Feedback sheet
  // exactly which part it is about (mock-exam:<level>:<part>).
  const pair = pairOf(target);
  const shell = (children: ReactNode, part?: string, bottomOffset?: number) => (
    <View style={[styles.screen, !!part && { paddingTop: FEEDBACK_CORNER_BELOW }, { backgroundColor: colors.background }]}>
      {children}
      {part ? <ScreenFeedback level={level} languagePair={pair} currentCard={`mock-exam:${level}:${part}`} /> : null}
    </View>
  );
  const card = (children: ReactNode) => (
    <Card classicStyle={styles.card} boxStyle={styles.brutalCard}>
      {children}
    </Card>
  );

  if (phase === 'loading') return shell(<ActivityIndicator style={styles.centered} color={colors.tint} />);

  if (phase === 'unavailable' || phase === 'empty' || !exam) {
    return shell(
      <View style={styles.body}>
        {card(<Text style={[styles.line, { color: colors.textMuted }]}>{phase === 'empty' ? s.emptyBody : s.unavailableBody}</Text>)}
        <ExamButton testID="mock-back" label={s.exit} onPress={() => router.back()} />
      </View>,
      phase === 'empty' ? 'empty' : 'unavailable',
    );
  }

  if (closeError) {
    return shell(
      <View style={styles.body}>
        {card(<TroubleCat testID="mock-close-error" detail={t().trouble.notSaved} />)}
        <ExamButton testID="mock-close-retry" label={s.tryAgain} onPress={() => void closePaper(timedOut)} />
      </View>,
      'close-error',
    );
  }

  if (phase === 'intro') {
    const rule = exam.rule;
    return shell(
      <ScrollView contentContainerStyle={styles.body}>
        {card(
          <>
            <Text style={[styles.title, { color: colors.text }]}>{s.title(level)}</Text>
            <Text style={[styles.line, { color: colors.textMuted }]}>{exam.official ? s.modelNote(level) : s.modelNoteIntl(level)}</Text>
            {exam.papers.map((p) => (
              <Text key={p.id} testID={`mock-paper-${p.id}`} style={[styles.line, { color: colors.text }]}>
                {p.placeholder
                  ? s.paperLineSoon(p.name, p.minutes)
                  : rule.kind === 'scale'
                    ? s.mockPaperLine(p.name, p.minutes, p.tasks.length)
                    : s.paperLine(p.name, p.minutes, p.tasks.length, p.points)}
              </Text>
            ))}
            <Text style={[styles.line, { color: colors.text }]}>{rule.kind === 'groups' ? s.passRule(rule.groups[0].needed, rule.groups[0].of) : rule.kind === 'total' ? s.passRuleTotal(rule.needed, rule.of) : rule.kind === 'scale' ? s.passRuleScale(rule.needed) : rule.each ? s.passRuleEach(rule.passPct) : s.passRuleAverage(rule.passPct)}</Text>
            <Text style={[styles.note, { color: colors.textMuted }]}>{mockIsFullLength(level) ? s.fullNote : s.shortNote}</Text>
          </>,
        )}
        {saved ? (
          <>
            <ExamButton testID="mock-resume" label={s.resume(Math.min(saved.done.length + 1, exam.papers.length), exam.papers.length)} onPress={resume} />
            <ExamButton testID="mock-start-over" secondary label={s.startOver} onPress={startOver} />
          </>
        ) : (
          <ExamButton testID="mock-begin" label={s.begin} onPress={begin} />
        )}
        <ExamButton testID="mock-exit" secondary label={s.exit} onPress={() => router.back()} />
      </ScrollView>,
      'intro',
    );
  }

  if (phase === 'paperIntro' && paper) {
    return shell(
      <ScrollView contentContainerStyle={styles.body}>
        {card(
          <>
            <Text style={[styles.note, { color: colors.tintText }]}>{s.paperOf(paperIdx + 1, exam.papers.length)}</Text>
            <Text style={[styles.title, { color: colors.text }]}>{paper.name}</Text>
            <Text style={[styles.line, { color: colors.textMuted }]}>
              {paper.placeholder
                ? s.paperLineSoon(paper.name, paper.minutes)
                : exam.rule.kind === 'scale'
                  ? s.mockPaperMeta(paper.minutes, paper.tasks.length)
                  : s.paperMeta(paper.minutes, paper.tasks.length, paper.points)}
            </Text>
            {paper.tasks.some((tk) => tk.skill === 'listening') && !canSpeak && <Text style={[styles.note, { color: colors.warningText }]}>{s.noVoice}</Text>}
            {timedOut && <Text style={[styles.note, { color: colors.warningText }]}>{s.timeUp}</Text>}
          </>,
        )}
        <ExamButton testID="mock-start-paper" label={s.startPaper} onPress={startPaper} />
      </ScrollView>,
      `${paper.id}:intro`,
    );
  }

  if (phase === 'speaking') {
    return shell(
      <ScrollView contentContainerStyle={styles.body}>
        {card(
          <>
            <Text testID="mock-speaking-title" style={[styles.title, { color: colors.text }]}>
              {s.speakingTitle}
            </Text>
            <Text style={[styles.line, { color: colors.textMuted }]}>{exam.rule.kind === 'groups' ? s.speakingBody : s.speakingBodyScaled}</Text>
          </>,
        )}
        <ExamButton testID="mock-speaking-continue" label={s.continue} onPress={() => void closePaper(false)} />
      </ScrollView>,
      'speaking',
    );
  }

  if (phase === 'result' && result) {
    return shell(<MockResultView result={result} timedOut={timedOut} fullLength={mockIsFullLength(level)} grammarMissed={grammarMissed} onReview={() => setPhase('review')} onRetry={retry} onExit={() => router.back()} />, 'result');
  }

  if (phase === 'review' && result) {
    return shell(<MockReviewView result={result} onBack={() => setPhase('result')} />, 'review');
  }

  if (leaving) {
    return shell(
      <View style={styles.body}>
        {card(
          <>
            <Text style={[styles.title, { color: colors.text }]}>{s.leaveTitle}</Text>
            <Text style={[styles.line, { color: colors.textMuted }]}>{s.leaveBody}</Text>
          </>,
        )}
        <ExamButton
          testID="mock-leave"
          label={s.leave}
          onPress={() => {
            void saveOpenPaper();
            router.back();
          }}
        />
        <ExamButton testID="mock-keep-going" secondary label={s.keepGoing} onPress={() => setLeaving(false)} />
      </View>,
      'leave',
    );
  }

  if (phase === 'task' && paper && task) {
    const last = taskIdx + 1 >= paper.tasks.length;
    return shell(
      <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <RoundHeader
          onExit={() => setLeaving(true)}
          exitTestID="mock-close"
          exitLabel={s.leaveTitle}
          progress={{ done: taskIdx, total: paper.tasks.length }}
          progressTestID="mock-progress"
          center={
            <Text testID="mock-clock" style={[styles.clock, { color: left <= CLOCK_WARNING_SECONDS ? colors.warningText : colors.tintText }]}>
              ⏱ {formatClock(left)}
            </Text>
          }
          xp={false}
          level={level}
          languagePair={pair}
          currentCard={`mock-exam:${level}:${paper.id}:${task.id}`}
        />
        <Text style={[styles.paperName, { color: colors.text }]} numberOfLines={1}>
          {paper.name}
        </Text>
        <Text testID="mock-task-counter" style={[styles.counter, { color: colors.textMuted }]}>
          {s.taskOf(taskIdx + 1, paper.tasks.length)}
        </Text>
        {/* the scroller also remounts per task (key), otherwise the new task opens at the previous scroll
            position: its top slides out of view and the "Next task" button stays in the same place under the finger.
            A speaking task keeps the keyboard up while the learner scrolls to its photo or sheet. */}
        <DockSlotProvider host={dock}>
          <ScrollView
            ref={scrollRef}
            key={task.id}
            testID="mock-scroll"
            style={{ marginBottom: dock.bottomOffset ?? (kbHeight > 0 ? dockLift : 0) }}
            contentContainerStyle={styles.body}
            keyboardShouldPersistTaps="handled"
            keyboardDismissMode={task.kind === 'speaking' ? 'none' : keyboardDismissOnDrag()}
          >
            <MockTaskCard
              key={task.id}
              task={task}
              answer={answers[task.id] ?? {}}
              onAnswer={(key, value) => onAnswer(task.id, key, value)}
              target={target}
              canSpeak={canSpeak}
              glossary={mockGlossary(task, glossaryIndex, learned)}
              inheritedChoice={followedChoice(paper.tasks, taskIdx, answers)}
              onHoldClock={holdClock}
              onNextTask={nextTask}
              lastTask={last}
              onScrollTo={(y) => scrollRef.current?.scrollTo({ y: Math.max(0, y + spacing.lg - spacing.sm), animated: true })}
            />
            {/* a speaking task has its own primary button (it follows the step of the task and docks above the keyboard) */}
            {task.kind !== 'speaking' && <ExamDockAction tone="next" testID="mock-next-task" label={last ? s.finishPaper : undefined} onPress={nextTask} />}
          </ScrollView>
        </DockSlotProvider>
        {dock.node}
      </KeyboardAvoidingView>,
      undefined,
      dock.bottomOffset,
    );
  }

  return shell(<ActivityIndicator style={styles.centered} color={colors.tint} />);
}

const styles = StyleSheet.create({
  screen: { flex: 1, paddingTop: spacing.xl },
  flex: { flex: 1 },
  centered: { flex: 1 },
  body: { padding: spacing.lg, paddingBottom: FAB_CLEARANCE, gap: spacing.md },
  card: { borderRadius: radius.lg, padding: spacing.lg, gap: spacing.md },
  brutalCard: { padding: spacing.lg, gap: spacing.md },
  title: { fontSize: fontSize.xl, fontWeight: fontWeight.bold, textAlign: 'center' },
  line: { fontSize: fontSize.md, textAlign: 'center' },
  note: { fontSize: fontSize.sm, textAlign: 'center' },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.md, paddingHorizontal: spacing.lg },
  close: { fontSize: fontSize.xl, fontWeight: fontWeight.bold },
  paperName: { flexShrink: 0, paddingHorizontal: spacing.lg, fontSize: fontSize.md, fontWeight: fontWeight.semibold, textAlign: 'center' },
  clock: { fontSize: fontSize.md, fontWeight: fontWeight.bold },
  cornerClear: { width: FEEDBACK_CORNER_CLEAR - 16 },
  counter: { fontSize: fontSize.sm, textAlign: 'center', paddingTop: spacing.xs },
});
