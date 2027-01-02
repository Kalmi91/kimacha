import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { Keyboard, KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import LoadingCat from '@/components/LoadingCat';
import { Text } from '@/components/KText';
import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';

import Colors from '@/constants/Colors';
import { fontSize, fontWeight, radius, spacing } from '@/constants/Theme';
import type { Level } from '@/data/words';
import { getDb } from '@/lib/database';
import { useLearner } from '@/lib/learner';
import { sourceFor } from '@/lib/languagePair';
import { t } from '@/lib/i18n';
import { closeOrCourse } from '@/lib/closeScreen';
import { useTheme } from '@/lib/ThemeContext';
import { syllabusForLevel, syllabusLevels, hasLesson } from '@/lib/grammar/syllabus';
import { GRAMMAR_RANDOM_KEY, evidenceFromRows, type TopicEvidence } from '@/lib/grammar/randomRound';
import type { RoundData } from '@/lib/grammar/randomRoundView';
import {
  MINI_CHECK_SIZE, LONG_TEST_SIZE,
  abandonRound, beginRound,
  closeRound,
  drillList,
  finishLesson,
  gapCount,
  isLevelClean,
  isLevelDone,
  levelProgress,
  loadSmallState,
  openLesson,
  markShown,
  repairSmallRun,
  settleShown, resolveAnswer,
  roundRight,
  roundRows,
  runSize,
  saveSmallState,
  setStartPct,
  startDrill,
  startRound,
  topicWhy,
  type RowStatus,
  type SmallCur,
  type SmallState,
} from '@/lib/grammar/smallTest';
import { levelPercent, levelShownKey, parseShownPct, shownLabel, shownPctOf } from '@/lib/grammar/levelTest';
import { loadResumeValue } from '@/lib/resumeStore';
import { hasSmallTest, levelTestRoute } from '@/lib/grammar/levelTestRoute';
import { evidenceOf, smallTestView, type SmallView } from '@/lib/grammar/smallTestView';
import { Card } from '@/components/grammar/Brutal';
import { NewKindDrillItem } from '@/components/grammar/NewKinds';
import AnswerFeedbackBox from '@/components/grammar/AnswerFeedbackBox';
import ItemAnswer from '@/components/grammar/ItemAnswer';
import LevelTestFeedback, { DockNext } from '@/components/grammar/LevelTestFeedback';
import { ProgressBar } from '@/components/grammar/Themed';
import type { LookedUp } from '@/components/exam/ExamTypeCard';
import TestQuestionView from '@/components/grammar/TestQuestionView';
import ExamButton from '@/components/exam/ExamButton';
import { missOfItem, type GrammarMiss } from '@/lib/grammar/roundMiss';
import { huPairMap, huPairTexts } from '@/lib/grammar/huPairs';
import { isMatchItem } from '@/lib/games/content';
import { noteTask } from '@/lib/stepDetail';
import GrammarResult from '@/components/grammar/GrammarResult';
import MistypedButton from '@/components/grammar/MistypedButton';
import { DockSlotProvider, useDockSlot } from '@/components/learn/DockSlot';
import { FAB_CLEARANCE } from '@/components/learn/DockedAction';
import RoundHeader from '@/components/RoundHeader';

// The grammar Small test ("A1 test" .. "C1 test", route /grammar/small-test?level=a1 .. c1): 10 or 20 adaptive questions per round, the level's
// topics (core first), the engine and the saved run are lib/grammar/smallTest.ts. Screens: the round start (topic list with
// new / repeat), the questions (the level test's question cards; the four typed kinds use the drill components), the stop
// after a topic's repeated misses (lesson, then a 3-question check), the end of the round. Every wrong answer has an "I
// mistyped" button (counts as right). Every settled main question is written as the level test writes it: the topic's
// evidence in GRAMMAR_RANDOM_KEY, which is what the lesson row's percent and tick read. The quick check is not written.
// The run is saved after every step (resume store), so leaving with the X continues on the same question.

interface Result {
  cur: SmallCur;
  ok: boolean;
  given?: string;
  lookedUp?: LookedUp;
}

// A double tap on Next must not answer the next question too (same guard as the Nagy teszt): for TAP_GUARD_MS after a new
// question appears, an answer is dropped and the question starts again.
const TAP_GUARD_MS = 500;

// the level the route names, until the load settles the real one (an unknown name starts as A1)
const asLevel = (raw: unknown): Level => (['A1', 'A2', 'B1', 'B2', 'C1'] as Level[]).find((l) => l.toLowerCase() === String(raw ?? '').toLowerCase()) ?? 'A1';

const STATUS_COLOR: Record<RowStatus, 'success' | 'warning' | 'danger'> = { learned: 'success', more: 'warning', lesson: 'danger' };

// the route keeps one screen when only `level` changes (the next-level button), so the level is the key: a new level rebuilds it
export default function SmallTestScreen() {
  return <SmallTestLevel key={String(useLocalSearchParams<{ level?: string }>().level ?? '').toLowerCase()} />;
}

function SmallTestLevel() {
  const { theme } = useTheme();
  const colors = Colors[theme];
  const s = t().smallTest;
  const router = useRouter();
  const params = useLocalSearchParams<{ level?: string }>();
  const { strictAccents, refresh } = useLearner();
  const dock = useDockSlot(colors);

  const [data, setData] = useState<RoundData | null>(null);
  const [view, setView] = useState<SmallView | null>(null);
  const [level, setLevel] = useState<Level>(() => asLevel(params.level));
  const [st, setSt] = useState<SmallState | null>(null);
  const [empty, setEmpty] = useState(false);
  const [result, setResult] = useState<Result | null>(null);
  // the wrong answers of the round on screen, for the end screen's Mistakes list (not kept over an app kill)
  const [misses, setMisses] = useState<GrammarMiss[]>([]);
  const stRef = useRef<SmallState | null>(null);
  const viewRef = useRef<SmallView | null>(null);
  const evRef = useRef<Map<string, TopicEvidence>>(new Map());
  // what the Grammar tab's level number is made of: the level test's stored standing and the evidence of the level's topics
  const [standing, setStanding] = useState<{ shown: number | null; ev: Map<string, TopicEvidence> }>({ shown: null, ev: new Map() });
  const pairRef = useRef('');
  const levelRef = useRef<Level>(asLevel(params.level));
  const seedRef = useRef(0);
  const away = useRef(false);
  const tapGuardUntil = useRef(0);
  const [redo, setRedo] = useState(0);
  const queue = useRef<Promise<void>>(Promise.resolve());
  const enqueue = useCallback((job: () => Promise<void>) => {
    queue.current = queue.current.then(job).catch(() => {});
  }, []);

  const commit = useCallback(
    (next: SmallState) => {
      if (next.run?.current && next.run.current !== stRef.current?.run?.current) tapGuardUntil.current = Date.now() + TAP_GUARD_MS;
      stRef.current = next;
      setSt(next);
      enqueue(async () => void (await saveSmallState(getDb(), pairRef.current, levelRef.current, next)));
    },
    [enqueue],
  );

  useEffect(() => {
    let alive = true;
    (async () => {
      const db = getDb();
      const { target, source } = await refresh(['direction', 'strictAccents']);
      const levels = syllabusLevels(target);
      const userLevel = (await db.getLevel()).level;
      const wanted = levels.find((l) => l.toLowerCase() === String(params.level ?? '').toLowerCase());
      const lvl: Level = wanted ?? (levels.includes(userLevel as Level) ? (userLevel as Level) : levels[0]);
      const d: RoundData = {
        learnedLang: target,
        contentLang: sourceFor(target, source),
        userLevel,
        levels,
        startLevel: lvl,
        topics: syllabusForLevel(lvl, target).filter((tp) => hasLesson(target, tp.id)),
        cache: { seed: -1, map: new Map() },
      };
      const seed = Date.now() % 2147483647;
      const v = smallTestView(d, seed, lvl);
      const ev = evidenceFromRows(await db.getGameProgress(GRAMMAR_RANDOM_KEY));
      const pair = `${d.contentLang}→${d.learnedLang}`;
      let state = await loadSmallState(db, pair, lvl);
      const savedShown = parseShownPct(await loadResumeValue(db, levelShownKey(pair, lvl)).catch(() => null));
      if (!alive) return;
      if (v.topics.every((tp) => v.pool(tp.id).length === 0)) {
        setEmpty(true);
        setData(d);
        return;
      }
      let evNow = ev;
      const left = state.run;
      if (left?.shown && left.phase === 'ask' && left.current) {
        const written = evidenceOf(d, seed, v, ev, left.current, left.shown.ok);
        if (written) {
          evNow = written.map;
          enqueue(() => getDb().setGameProgress(GRAMMAR_RANDOM_KEY, left.current!.topic, 'evidence', written.topicEvidence));
        }
      }
      if (state.run) state = repairSmallRun(settleShown(state, v.pool), v.pool);
      if (!state.run) state = startRound(state, v.topics, v.pool, seed);
      else if (state.run.phase === 'lesson') state = finishLesson(state, v.pool);
      pairRef.current = pair;
      levelRef.current = lvl;
      seedRef.current = seed;
      viewRef.current = v;
      evRef.current = evNow;
      setStanding({ shown: savedShown, ev: evNow });
      stRef.current = state;
      tapGuardUntil.current = Date.now() + TAP_GUARD_MS;
      enqueue(async () => void (await saveSmallState(db, pair, lvl, state)));
      setLevel(lvl);
      setView(v);
      setSt(state);
      setData(d);
    })().catch(() => {});
    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- the load runs once per visit
  }, []);

  // back from the lesson (the route stays on the stack under it): the quick check starts
  useFocusEffect(
    useCallback(() => {
      if (away.current) {
        away.current = false;
        const cur = stRef.current;
        if (cur && viewRef.current && cur.run?.phase === 'lesson') commit(finishLesson(cur, viewRef.current.pool));
      }
      return () => {
        if (stRef.current?.run?.phase === 'lesson') away.current = true;
      };
    }, [commit]),
  );

  const shell = (children: ReactNode) => <View style={[styles.screen, { backgroundColor: colors.background }]}>{children}</View>;

  // the loading spinner never traps the learner: the X is there too
  const waiting = () =>
    shell(
      <View style={styles.flex}>
        <RoundHeader onExit={() => closeOrCourse(router)} exitTestID="small-test-close" exitLabel={s.leave} xp={false} />
        <LoadingCat style={styles.flex} />
      </View>,
    );

  if (empty) {
    return shell(
      <View style={styles.flex}>
        <RoundHeader onExit={() => closeOrCourse(router)} exitTestID="small-test-close" exitLabel={s.leave} xp={false} />
        <Text testID="small-test-empty" style={[styles.line, { color: colors.text, padding: spacing.lg }]}>{s.empty}</Text>
      </View>,
    );
  }
  if (!data || !view || !st || !st.run) return waiting();

  const run = st.run;
  const size = runSize(run);
  const pair = `${data.contentLang}→${data.learnedLang}`;
  const titleOf = (id: string) => {
    const tp = data.topics.find((x) => x.id === id);
    return tp ? tp.title[data.contentLang] ?? tp.title.en : id;
  };
  const inMini = run.phase === 'mini';

  const headerText =
    run.phase === 'ask'
      ? s.header(level, run.answers.length + 1, size)
      : run.phase === 'mini'
        ? s.miniHeader((run.mini?.answers.length ?? 0) + 1, MINI_CHECK_SIZE)
        : run.phase === 'drill'
          ? s.drillHeader(level, (run.drill?.i ?? 0) + 1, run.drill?.list.length ?? 0)
          : run.phase === 'stop' || run.phase === 'lesson'
            ? s.header(level, run.answers.length, size)
            : s.headerRound(level, run.round);
  const headerFor = (part: string) => (
    <RoundHeader
      onExit={() => closeOrCourse(router)}
      exitTestID="small-test-close"
      exitLabel={s.leave}
      center={<Text testID="small-test-header" style={[styles.counter, { color: colors.textMuted }]}>{headerText}</Text>}
      level={data.userLevel}
      languagePair={pair}
      currentCard={`grammar-small-test:${level}:${part}`}
    />
  );
  const prog = levelProgress(st, view.coreIds);
  // the Grammar tab's level number (LevelStanding.tsx, useLevelShown): the larger of the stored standing and levelPercent; labelled with shownLabel
  const levelPct = shownPctOf(standing.shown, levelPercent(data.topics.map((tp) => tp.id), standing.ev));
  const progressPct = run.phase === 'drill' ? ((run.drill?.i ?? 0) / Math.max(1, run.drill?.list.length ?? 1)) * 100 : run.phase === 'end' || run.phase === 'intro' ? (run.phase === 'end' ? levelPct : 0) : (run.answers.length / size) * 100;
  const progress = (
    <ProgressBar
      testID="small-test-progress"
      trackProps={{ testID: 'small-test-progress' }}
      fillProps={{ testID: 'small-test-progress-fill' }}
      pct={progressPct}
      brutalStyle={styles.brutalProgress}
      trackStyle={styles.track}
      trackColor={colors.card}
      fillStyle={styles.fill}
      fillColor={colors.tint}
    />
  );

  // ---------------------------------------------------------------- settling an answer
  const settle = (ok: boolean, mistyped = false) => {
    const cur = stRef.current?.run?.current;
    const v = viewRef.current;
    if (!cur || !v || !stRef.current) return;
    const about = v.find(cur.topic, cur.qid)?.q;
    noteTask(cur.topic, cur.qid, ok, { lang: data.learnedLang, question: about?.review.question, given: result?.given, correct: about?.review.answer, options: about?.view.card === 'choice' ? about.view.options : undefined, lookedUp: result?.lookedUp });
    const written = evidenceOf(data, seedRef.current, v, evRef.current, cur, ok);
    if (written) {
      evRef.current = written.map;
      setStanding((p) => ({ ...p, ev: written.map }));
      enqueue(() => getDb().setGameProgress(GRAMMAR_RANDOM_KEY, cur.topic, 'evidence', written.topicEvidence));
    }
    if (!ok && !mistyped && cur.role !== 'mini' && cur.role !== 'drill') {
      const f = v.find(cur.topic, cur.qid);
      const huTexts = data.contentLang === 'hu' && f?.item && isMatchItem(f.item) ? huPairTexts(f.item, huPairMap(data.learnedLang, cur.topic)) : null;
      const miss: GrammarMiss | null = f?.q ? { prompt: f.q.review.question, given: result?.lookedUp === 'right' ? null : result?.given ?? null, correct: f.q.review.answer } : f?.item ? missOfItem(f.item, data.contentLang, result?.given, huTexts) : null;
      if (miss) setMisses((m) => [...m, miss]);
    }
    Keyboard.dismiss();
    setResult(null);
    commit(resolveAnswer(stRef.current, v.pool, ok, mistyped));
  };

  // the result card opens: the answer is saved at once, so the X on the card does not lose it
  const show = (cur: SmallCur, ok: boolean, given?: string, lookedUp?: LookedUp) => {
    setResult({ cur, ok, given, lookedUp });
    if (stRef.current) commit(markShown(stRef.current, ok));
  };

  // ---------------------------------------------------------------- 1. the round start
  if (run.phase === 'intro') {
    return shell(
      <View style={styles.flex}>
        {headerFor('intro')}
        {progress}
        <ScrollView testID="small-test-intro" contentContainerStyle={styles.body}>
          <Text testID="small-test-intro-title" style={[styles.title, { color: colors.text }]}>{s.introTitle}</Text>
          {isLevelDone(st, view.coreIds) ? <Text testID="small-test-intro-review" style={[styles.note, { color: colors.textMuted }]}>{s.introReview}</Text> : null}
          <Card classicStyle={styles.card} boxStyle={styles.brutalCard}>
            <Text style={[styles.rowsTitle, { color: colors.textMuted }]}>{s.introTopics}</Text>
            {run.topics.map((tp) => (
              <View key={tp.id} testID={`small-test-intro-topic-${tp.id}`} style={styles.topicRow}>
                <Text style={[styles.topicName, { color: colors.text }]}>{titleOf(tp.id)}</Text>
                <Text
                  testID={`small-test-intro-tag-${tp.id}`}
                  style={[styles.tag, { color: { gap: colors.dangerText, weak: colors.warningText, new: colors.tintText, repeat: colors.textMuted }[topicWhy(tp)] }, topicWhy(tp) !== 'repeat' && { fontWeight: fontWeight.bold }]}
                >
                  {{ gap: s.tagMissed, weak: s.tagWeak, new: s.tagNew, repeat: s.tagRepeat }[topicWhy(tp)]}
                </Text>
              </View>
            ))}
          </Card>
          <Text style={[styles.note, { color: colors.textMuted }]}>{s.introNote}</Text>
          <ExamButton testID="small-test-start" label={s.start} onPress={() => commit(setStartPct(beginRound(st, view.pool), levelPct))} />
          <ExamButton testID="small-test-start-long" label={s.startLong} onPress={() => commit(setStartPct(beginRound(st, view.pool, LONG_TEST_SIZE), levelPct))} />
        </ScrollView>
      </View>,
    );
  }

  // ---------------------------------------------------------------- 2. the stop
  if (run.phase === 'stop' || run.phase === 'lesson') {
    const topic = run.stopTopic ?? '';
    return shell(
      <View style={styles.flex}>
        {headerFor('stop')}
        {progress}
        <ScrollView testID="small-test-stop" contentContainerStyle={styles.body}>
          <Text testID="small-test-stop-title" style={[styles.title, { color: colors.text }]}>{s.stopTitle}</Text>
          <Card classicStyle={styles.card} boxStyle={styles.brutalCard}>
            <Text testID="small-test-stop-misses" style={[styles.misses, { color: colors.dangerText }]}>{s.stopMisses(3)}</Text>
            <Text testID="small-test-stop-topic" style={[styles.topicHead, { color: colors.text }]}>{titleOf(topic)}</Text>
            <Text style={[styles.line, { color: colors.textMuted }]}>{s.stopNeeds}</Text>
          </Card>
          <Card classicStyle={styles.card} boxStyle={styles.brutalCard}>
            <Text style={[styles.step, { color: colors.text }]}>📖 {s.stepRead}</Text>
            <Text style={[styles.step, { color: colors.text }]}>✏️ {s.stepPractise}</Text>
            <Text style={[styles.step, { color: colors.text }]}>✅ {s.stepCheck(MINI_CHECK_SIZE)}</Text>
          </Card>
          <Text testID="small-test-stop-then" style={[styles.note, { color: colors.textMuted }]}>
            {run.answers.length >= size ? s.stopThenEnd : s.stopThen(run.answers.length + 1)}
          </Text>
          <ExamButton
            testID="small-test-stop-open"
            label={s.openLesson}
            onPress={() => {
              commit(openLesson(st));
              router.push(`/grammar/${topic}` as never);
            }}
          />
          <ExamButton
            testID="small-test-stop-later"
            secondary
            label={s.endLater}
            onPress={() => {
              commit(abandonRound(st));
              closeOrCourse(router);
            }}
          />
        </ScrollView>
      </View>,
    );
  }

  // ---------------------------------------------------------------- 3. the end of the round
  if (run.phase === 'end') {
    const rows = roundRows(st);
    const right = roundRight(run);
    const label = (r: RowStatus) => (r === 'learned' ? s.statusLearned : r === 'lesson' ? s.statusLesson : s.statusMore);
    const newRound = () => (setMisses([]), commit(startRound(closeRound(st), view.topics, view.pool, (Date.now() + st.rounds * 7919) % 2147483647)));
    const drillN = !run.drilled ? drillList(st, view.pool).length : 0;
    const nextLevel = data.levels[data.levels.indexOf(level) + 1];
    const goNext = isLevelDone(st, view.coreIds) && nextLevel && hasSmallTest(nextLevel) ? nextLevel : null;
    const clean = isLevelClean(st, view.topics.filter((tp) => view.pool(tp.id).length > 0).map((tp) => tp.id), view.coreIds);
    const gapsLine = gapCount(st) + st.fixed > 0;
    return shell(
      <View style={styles.flex}>
        {headerFor('end')}
        {progress}
        <View testID="small-test-end" style={styles.flex}>
        <GrammarResult
          correct={right}
          total={run.answers.length}
          scoreTestID="small-test-end-title"
          misses={misses}
          onRetake={() => (drillN > 0 ? commit(startDrill(st, view.pool)) : goNext ? (commit(closeRound(st)), router.replace(levelTestRoute(goNext) as never)) : newRound())}
          onBack={() => (commit(closeRound(st)), closeOrCourse(router))}
          retakeLabel={drillN > 0 ? s.endDrill(drillN) : goNext ? s.endNext(goNext) : s.newRound}
          retakeTestID={drillN > 0 ? 'small-test-end-drill' : goNext ? 'small-test-end-next' : 'small-test-end-new'}
          backTestID="small-test-end-done"
          middle={drillN > 0 || goNext ? <ExamButton testID="small-test-end-new" secondary label={drillN > 0 ? s.newRound : s.endReview} onPress={newRound} /> : null}
        >
          <Card classicStyle={styles.card} boxStyle={styles.brutalCard}>
            {rows.map((r) => (
              <Pressable
                key={r.id}
                testID={`small-test-end-topic-${r.id}`}
                accessibilityRole="button"
                accessibilityLabel={s.topicRowLabel(titleOf(r.id), label(r.status))}
                style={styles.topicRow}
                onPress={() => router.push(`/grammar/${r.id}` as never)}
              >
                <Text style={[styles.topicName, { color: colors.text }]}>{titleOf(r.id)}</Text>
                <Text testID={`small-test-end-status-${r.id}`} style={[styles.status, { color: colors[STATUS_COLOR[r.status]] }]}>{label(r.status)}</Text>
              </Pressable>
            ))}
          </Card>
          {gapsLine || clean || run.drilled ? (
            <Card classicStyle={styles.card} boxStyle={styles.brutalCard}>
              {gapsLine ? <Text testID="small-test-end-gaps" style={[styles.line, { color: colors.text }]}>{s.endGaps(gapCount(st), st.fixed)}</Text> : null}
              {clean ? <Text testID="small-test-end-clean" style={[styles.line, { color: colors.successText }]}>{s.endClean(level)}</Text> : null}
              {run.drilled ? <Text testID="small-test-end-drilled" style={[styles.line, { color: colors.text }]}>{s.endDrilled(run.drilled.right, run.drilled.total)}</Text> : null}
            </Card>
          ) : null}
          <Card classicStyle={styles.card} boxStyle={styles.brutalCard}>
            <Text testID="small-test-end-level" style={[styles.line, { color: colors.text }]}>{s.levelLine(level, prog.learned, prog.total)}</Text>
            <ProgressBar
              testID="small-test-end-level-bar"
              trackProps={{ testID: 'small-test-end-level-bar' }}
              fillProps={{ testID: 'small-test-end-level-fill' }}
              pct={levelPct}
              brutalStyle={styles.brutalProgress}
              trackStyle={styles.levelTrack}
              trackColor={colors.card}
              fillStyle={styles.fill}
              fillColor={colors.success}
            />
            <Text testID="small-test-end-gain" style={[styles.line, { color: colors.text }]}>{s.endGain(level, shownLabel(run.startPct ?? levelPct), shownLabel(levelPct))}</Text>
            {isLevelDone(st, view.coreIds) ? <Text testID="small-test-end-level-done" style={[styles.line, { color: colors.successText }]}>{s.levelDone(level)}</Text> : null}
          </Card>
          <Card classicStyle={styles.card} boxStyle={styles.brutalCard}>
            <Text style={[styles.rowsTitle, { color: colors.textMuted }]}>{s.yourRounds}</Text>
            <View testID="small-test-end-chart" style={styles.chart}>
              {st.history.map((pct, i) => (
                <View key={i} style={styles.barCol}>
                  <Text style={[styles.barLabel, { color: colors.textMuted }]}>{s.barLabel(pct)}</Text>
                  <View
                    testID={`small-test-end-bar-${i}`}
                    accessibilityLabel={s.barLabel(pct)}
                    style={[styles.bar, { height: Math.max(4, pct * 0.6), backgroundColor: i === st.history.length - 1 ? colors.tint : colors.border }]}
                  />
                </View>
              ))}
            </View>
          </Card>
        </GrammarResult>
        </View>
      </View>,
    );
  }

  // ---------------------------------------------------------------- the questions (round and quick check)
  const cur = run.current;
  const found = cur ? view.find(cur.topic, cur.qid) : null;
  if (!cur || !found) return waiting();
  const part = `${inMini ? 'mini:' : run.phase === 'drill' ? 'drill:' : ''}${cur.qid}`;
  const guardOpen = () => Date.now() >= tapGuardUntil.current;

  // the answer is in: the level test's result card (a typed kind shows its own, then a short card for a miss)
  if (result) {
    if (found.q) {
      return shell(
        <View style={styles.flex}>
          {headerFor(part)}
          {progress}
          <DockSlotProvider host={dock}>
            <LevelTestFeedback
              onAccept={() => settle(true, true)}
              acceptTestID="small-test-mistyped"
              q={found.q}
              topicTitle={titleOf(cur.topic)}
              ok={result.ok}
              given={result.given}
              lookedUp={result.lookedUp}
              onNext={() => settle(result.ok)}
              onRule={() => router.push(`/grammar/${cur.topic}` as never)}
            />
          </DockSlotProvider>{dock.node}
        </View>,
      );
    }
    return shell(
      <View style={styles.flex}>
        {headerFor(part)}
        {progress}
        <DockSlotProvider host={dock}>
        <ScrollView contentContainerStyle={styles.body}>
          <AnswerFeedbackBox correct={false} badgeLabel={s.missTitle} testID="small-test-miss" style={styles.brutalCard}>
            <Text style={[styles.line, { color: colors.textMuted }]}>{titleOf(cur.topic)}</Text>
            {found.item ? <ItemAnswer item={found.item} contentLang={data.contentLang as never} given={result.given} strictAccents={strictAccents} /> : result.given ? (
              <Text testID="small-test-miss-given" style={[styles.line, { color: colors.dangerText }]}>{`${t().levelTest.youTyped}: ${result.given}`}</Text>
            ) : null}
          </AnswerFeedbackBox>
          <MistypedButton testID="small-test-mistyped" onPress={() => settle(true, true)} />
          <ExamButton testID="small-test-miss-lesson" secondary label={t().levelTest.openLesson} onPress={() => router.push(`/grammar/${cur.topic}` as never)} />
          <DockNext testID="small-test-miss-next" onPress={() => settle(false)} />
        </ScrollView>
        </DockSlotProvider>{dock.node}
      </View>,
    );
  }

  return shell(
    <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      {headerFor(part)}
      {progress}
      <View
        testID={run.phase === 'drill' ? 'small-test-drill' : 'small-test-question'}
        style={styles.flex}
        accessibilityLabel={run.phase === 'drill' ? headerText : s.progressLabel(run.answers.length + 1, size)}
      >
        <Text testID="small-test-topic" style={[styles.questionTopic, { color: colors.text }]}>{titleOf(cur.topic)}</Text>
        <DockSlotProvider host={dock}>
          {found.q ? (
            <TestQuestionView
              key={`${run.answers.length}:${part}:${redo}`}
              q={found.q}
              learnedLang={data.learnedLang}
              strictAccents={strictAccents}
              instant
              onDone={(ok, given, lookedUp) => (guardOpen() ? show(cur, ok, given, lookedUp) : setRedo((n) => n + 1))}
            />
          ) : (
            <ScrollView contentContainerStyle={styles.drill} keyboardShouldPersistTaps="handled">
              <NewKindDrillItem
                key={`${run.answers.length}:${part}:${redo}`}
                item={found.item!}
                learnedLang={data.learnedLang}
                contentLang={data.contentLang as never}
                strictAccents={strictAccents}
                endOnMiss
                onShown={(ok) => guardOpen() && stRef.current && commit(markShown(stRef.current, ok))}
                onDone={(ok, mistyped, given) => (!guardOpen() ? setRedo((n) => n + 1) : ok ? settle(true, !!mistyped) : show(cur, false, given))}
              />
            </ScrollView>
          )}
        </DockSlotProvider>
      </View>
      {dock.node}
    </KeyboardAvoidingView>,
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, paddingTop: spacing.xl },
  flex: { flex: 1 },
  body: { padding: spacing.lg, paddingBottom: FAB_CLEARANCE, gap: spacing.md },
  drill: { padding: spacing.lg, paddingBottom: FAB_CLEARANCE },
  card: { borderRadius: radius.lg, padding: spacing.lg, gap: spacing.md },
  brutalCard: { padding: spacing.lg, gap: spacing.md },
  title: { fontSize: fontSize.xl, fontWeight: fontWeight.bold, textAlign: 'center' },
  line: { fontSize: fontSize.md, textAlign: 'center' },
  note: { fontSize: fontSize.sm, textAlign: 'center' },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: spacing.lg },
  close: { fontSize: fontSize.xl, fontWeight: fontWeight.bold },
  counter: { fontSize: fontSize.sm },
  track: { height: 8, borderRadius: radius.xs, marginHorizontal: spacing.lg, marginTop: spacing.sm, overflow: 'hidden' },
  levelTrack: { height: 8, borderRadius: radius.xs, overflow: 'hidden' },
  fill: { height: '100%', borderRadius: radius.xs },
  brutalProgress: { marginHorizontal: spacing.lg, marginTop: spacing.sm },
  rowsTitle: { fontSize: fontSize.sm },
  topicRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, minHeight: 44 },
  topicName: { flex: 1, fontSize: fontSize.md },
  tag: { fontSize: fontSize.sm, minWidth: 72, textAlign: 'right' },
  status: { fontSize: fontSize.sm, fontWeight: fontWeight.semibold, textAlign: 'right' },
  misses: { fontSize: fontSize.md, fontWeight: fontWeight.bold, textAlign: 'center' },
  topicHead: { fontSize: fontSize.lg, fontWeight: fontWeight.bold, textAlign: 'center' },
  step: { fontSize: fontSize.md },
  questionTopic: { fontSize: fontSize.lg, fontWeight: fontWeight.semibold, textAlign: 'center', marginTop: spacing.sm },
  chart: { flexDirection: 'row', alignItems: 'flex-end', gap: spacing.sm, minHeight: 90 },
  barCol: { alignItems: 'center', justifyContent: 'flex-end', gap: 2 },
  bar: { width: 22, borderRadius: radius.xs },
  barLabel: { fontSize: 10 },
});
