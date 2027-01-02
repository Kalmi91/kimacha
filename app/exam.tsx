import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, View } from 'react-native';
import LoadingCat from '@/components/LoadingCat';
import { Text } from '@/components/KText';
import { useLocalSearchParams, useRouter } from 'expo-router';

import Colors from '@/constants/Colors';
import { fontSize, fontWeight, radius, spacing } from '@/constants/Theme';
import { getDb } from '@/lib/database';
import { useLearner } from '@/lib/learner';
import { PCIC_LEVELS, findPcicItem, pcicItemsForLevel, type PcicLevel, type PcicTarget } from '@/data/pcic';
import { levelExamAnswers, mergeExamAnswers } from '@/lib/grammar/examEvidence';
import { GRAMMAR_RANDOM_KEY, evidenceFromRows } from '@/lib/grammar/randomRound';
import { GRAMMAR_PROGRESS_KEY, doneGrammarTopicProgress, syllabusTopic } from '@/lib/grammar/syllabus';
import { resolvedTensesFromLessons, type ResolvedTense } from '@/lib/knownSentence';
import { t } from '@/lib/i18n';
import { activeSourceFor, pairOf, sourceFor } from '@/lib/languagePair';
import { recordWordAnswer } from '@/lib/missedWords';
import { useTheme } from '@/lib/ThemeContext';
import { useBackAsksBeforeLeave } from '@/lib/useBackAsksBeforeLeave';
import { localDateString } from '@/lib/usageStats';
import { loadSrsDay } from '@/lib/learn/srsDay';
import { Card } from '@/components/grammar/Brutal';
import TroubleCat from '@/components/TroubleCat';
import RoundHeader from '@/components/RoundHeader';
import ResultBadge from '@/components/ResultBadge';
import ScreenFeedback from '@/lib/screenFeedback';
import ExamButton from '@/components/exam/ExamButton';
import ExamChoiceCard from '@/components/exam/ExamChoiceCard';
import ExamMatchCard from '@/components/exam/ExamMatchCard';
import ExamSkillRow from '@/components/exam/ExamSkillRow';
import ExamSpeakCard from '@/components/exam/ExamSpeakCard';
import ExamTilesCard from '@/components/exam/ExamTilesCard';
import ExamTypeCard from '@/components/exam/ExamTypeCard';
import { FAB_CLEARANCE } from '@/components/learn/DockedAction';
import { FEEDBACK_CORNER_BELOW } from '@/components/learn/pcicStyles';
import { DockSlotProvider, useDockSlot } from '@/components/learn/DockSlot';
import { isRightTranslation } from '@/lib/learn/otherCardWord';
import { buildExam } from '@/lib/exam/builder';
import { gapSourcesForLevel, type GapSource } from '@/lib/exam/grammarItems';
import { requeueWrongWords } from '@/lib/exam/requeue';
import { EXAM_PASS_PCT, scoreExam, type ExamScore } from '@/lib/exam/score';
import { skillResults, weakLessons } from '@/lib/exam/skills';
import { EXAM_LEVELS, type ExamItem, type ExamItemResult } from '@/lib/exam/types';
import { examStatusFor } from '@/lib/exam/unlock';
import { topicsUpTo, wholeLevelCards } from '@/lib/exam/wholeLevel';
import type { Sm2Card } from '@/lib/sm2';
import { noteAnswer, noteFinish } from '@/lib/steps';

// The level exam screen.
// Intro -> questions (no lives; no feedback after a correct answer, after a wrong one
// the correct answer is shown) -> result (on a pass a button to the next level, no automatic switch; on a fail the score + retry). The result is saved in lib/exam/result.ts.

type Phase = 'loading' | 'locked' | 'empty' | 'intro' | 'running' | 'result';

interface Source {
  target: PcicTarget;
  cards: Sm2Card[];
  tenses: ReadonlySet<ResolvedTense>;
  gapSources: GapSource[];
  strictAccents: boolean;
}

function ExamItemView({ item, source, onDone }: { item: ExamItem; source: Source; onDone: (correct: boolean) => void }) {
  const s = t();
  switch (item.kind) {
    case 'word_type':
      return (
        <ExamTypeCard
          prompt={item.prompt}
          hint={item.hint}
          answer={item.answer}
          alsoRight={(typed) => {
            const card = findPcicItem(item.itemId);
            return !!card && isRightTranslation(typed, card, activeSourceFor(source.target), source.target, source.strictAccents);
          }}
          sentence={false}
          targetLang={source.target}
          strictAccents={source.strictAccents}
          onDone={onDone}
        />
      );
    case 'sent_type':
      return (
        <ExamTypeCard
          prompt={item.prompt}
          answer={item.answer}
          sentence
          targetLang={source.target}
          strictAccents={source.strictAccents}
          onDone={onDone}
        />
      );
    case 'sent_order':
      return <ExamTilesCard prompt={item.prompt} answerTokens={item.answerTokens} sentence={item.sentence} distractors={item.distractors} onDone={onDone} />;
    case 'match':
      return <ExamMatchCard pairs={item.pairs} onDone={onDone} />;
    case 'gap_mc':
      return <ExamChoiceCard heading={s.exam.chooseGap} text={item.sentence} options={item.options} correctIndex={item.correctIndex} onDone={onDone} />;
    case 'reading_mc':
      return <ExamChoiceCard heading={s.exam.readText} text={item.text} options={item.options} correctIndex={item.correctIndex} onDone={onDone} />;
    case 'speak':
      return (
        <ExamSpeakCard
          prompt={item.prompt}
          expected={item.expected}
          mode={item.mode}
          targetLang={source.target}
          strictAccents={source.strictAccents}
          onDone={onDone}
        />
      );
  }
}

export default function ExamScreen() {
  const { theme } = useTheme();
  const colors = Colors[theme];
  const s = t();
  // The typing question's Check / Next bar docks above the keyboard (components/learn/DockSlot.tsx).
  const dock = useDockSlot(colors);
  const router = useRouter();
  // `whole`: opened from the level button of the Progress tab. It asks from the whole level, learned here or not, so it is never locked.
  const params = useLocalSearchParams<{ level?: string; whole?: string }>();
  const whole = params.whole === '1';
  const { refresh, setLevel: saveLevel } = useLearner();
  const level: PcicLevel = EXAM_LEVELS.find((l) => l === params.level) ?? EXAM_LEVELS[0];

  const [phase, setPhase] = useState<Phase>('loading');
  const [source, setSource] = useState<Source | null>(null);
  const [exam, setExam] = useState<ExamItem[]>([]);
  const [index, setIndex] = useState(0);
  const [results, setResults] = useState<ExamItemResult[]>([]);
  const [score, setScore] = useState<ExamScore | null>(null);
  const [leaving, setLeaving] = useState(false);
  // The results of a last answer whose saving failed (offline, storage error): the retry button saves them again.
  const [finishFailed, setFinishFailed] = useState<ExamItemResult[] | null>(null);
  // Tells the exam runs apart in the grammar evidence ids; set at every start, kept across the finishFailed retry.
  const runId = useRef(0);
  // A hardware Back on a question asks like the ✕, and Back on the question keeps going with the answers given so far.
  useBackAsksBeforeLeave(phase === 'running' && !finishFailed, setLeaving);

  const make = useCallback(
    (src: Source): ExamItem[] =>
      buildExam({
        target: src.target,
        items: pcicItemsForLevel(level),
        cards: whole ? wholeLevelCards(level) : src.cards,
        tenses: src.tenses,
        gapSources: src.gapSources,
        lookup: findPcicItem,
        seed: Date.now(),
      }),
    [level, whole],
  );

  useEffect(() => {
    let alive = true;
    (async () => {
      const db = getDb();
      const { target } = await refresh(['direction']);
      const [cards, grammarRows, { strictAccents }] = await Promise.all([
        db.getPcicCards(),
        db.getGameProgress(GRAMMAR_PROGRESS_KEY),
        refresh(['strictAccents']),
      ]);
      if (!alive) return;
      const doneTopics = whole ? topicsUpTo(level, target) : [...doneGrammarTopicProgress(target, grammarRows).keys()];
      const src: Source = {
        target,
        cards,
        tenses: target === 'es' ? resolvedTensesFromLessons(doneTopics) : new Set<ResolvedTense>(),
        gapSources: gapSourcesForLevel(level, target, doneTopics),
        strictAccents,
      };
      setSource(src);
      if (!whole && !examStatusFor(level, target, cards, grammarRows).unlocked) {
        setPhase('locked');
        return;
      }
      const items = make(src);
      setExam(items);
      setPhase(items.length === 0 ? 'empty' : 'intro');
    })();
    return () => {
      alive = false;
    };
  }, [level, make, refresh, whole]);

  const start = () => {
    runId.current = Date.now();
    setIndex(0);
    setResults([]);
    setScore(null);
    setPhase('running');
  };

  const retry = () => {
    if (!source) return;
    setExam(make(source));
    start();
  };

  const finish = async (all: ExamItemResult[]) => {
    const sc = scoreExam(all);
    const db = getDb();
    const today = localDateString();
    await db.saveExamResult(level, sc.pct, sc.passed, today);
    // Every grammar answer is test evidence of its topic (the ids keep a retried save from doubling it).
    const merged = mergeExamAnswers(evidenceFromRows(await db.getGameProgress(GRAMMAR_RANDOM_KEY)), levelExamAnswers(all, runId.current), today);
    for (const topic of merged.touched) await db.setGameProgress(GRAMMAR_RANDOM_KEY, topic, 'evidence', merged.evidence.get(topic));
    // The card of a missed word item goes back to SM-2 review with `again`
    // (a grammar mistake has no card; for it the result page's lesson link is the feedback).
    // The fresh cards are also refreshed in memory, so that a retry does not draw the word that was just missed again.
    const back = source ? requeueWrongWords(source.cards, all, await loadSrsDay(db, today), today) : [];
    for (const card of back) await db.upsertPcicCard(card);
    if (source && back.length > 0) {
      const fresh = new Map(back.map((c) => [c.itemId, c]));
      setSource({ ...source, cards: source.cards.map((c) => fresh.get(c.itemId) ?? c) });
    }
    noteFinish();
    setScore(sc);
    setPhase('result');
  };

  const answered = (correct: boolean) => {
    const all = [...results, { item: exam[index], correct }];
    noteAnswer('exam', `${level}/${exam[index].kind}`, correct);
    setResults(all);
    // A word answer counts toward "My mistakes" (a failed match item does not say which pair was wrong, so only a right one counts).
    const item = exam[index];
    const wordIds = item.kind === 'word_type' ? [item.itemId] : item.kind === 'match' && correct ? item.itemIds : [];
    for (const id of wordIds) void recordWordAnswer(id, correct, pairOf(source?.target ?? 'es'));
    if (index + 1 >= exam.length) finish(all).catch(() => setFinishFailed(all));
    else setIndex(index + 1);
  };

  const levelIdx = PCIC_LEVELS.indexOf(level);
  const nextLevel = PCIC_LEVELS[levelIdx + 1];
  const goNext = async () => {
    if (!nextLevel) return;
    await saveLevel(nextLevel);
    router.back();
  };

  const counts = (skill: ExamItem['skill']) => exam.filter((i) => i.skill === skill).length;

  // At a weak word (or reading) point, back to the learn tab, on the current level's deck.
  const practiceWords = async () => {
    await saveLevel(level);
    router.back();
  };

  // The 💬 is on every part of the level exam; the `part` tells the Feedback sheet exactly
  // which part it is (exam:<level>:<part>). On a typing question the 💬 sits above the docked bar.
  const pair = pairOf(source?.target ?? 'es');
  const shell = (children: ReactNode, part?: string, bottomOffset?: number) => (
    <View style={[styles.screen, !!part && { paddingTop: FEEDBACK_CORNER_BELOW }, { backgroundColor: colors.background }]}>
      {children}
      {part ? <ScreenFeedback level={level} languagePair={pair} currentCard={`exam:${level}:${part}`} /> : null}
    </View>
  );

  if (finishFailed) {
    const again = finishFailed;
    return shell(
      <View style={styles.body}>
        <TroubleCat testID="exam-finish-error" detail={s.trouble.notSaved} />
        <ExamButton
          testID="exam-finish-retry"
          label={s.exam.tryAgain}
          onPress={() => {
            setFinishFailed(null);
            finish(again).catch(() => setFinishFailed(again));
          }}
        />
      </View>,
      'finish-error',
    );
  }

  if (phase === 'loading') {
    return shell(<LoadingCat style={styles.centered} />);
  }

  if (phase === 'locked' || phase === 'empty') {
    return shell(
      <View style={styles.body}>
        <Card classicStyle={styles.card} boxStyle={styles.brutalCard}>
          <Text style={[styles.title, { color: colors.text }]}>{phase === 'locked' ? s.exam.lockedTitle : s.exam.title(level)}</Text>
          <Text style={[styles.line, { color: colors.textMuted }]}>{phase === 'locked' ? s.exam.lockedBody : s.exam.emptyBody}</Text>
        </Card>
        <ExamButton testID="exam-back" label={s.exam.back} onPress={() => router.back()} />
      </View>,
      phase,
    );
  }

  if (phase === 'intro') {
    return shell(
      <View style={styles.body}>
        <Card classicStyle={styles.card} boxStyle={styles.brutalCard}>
          <Text style={[styles.title, { color: colors.text }]}>{s.exam.title(level)}</Text>
          {counts('words') > 0 && <Text style={[styles.line, { color: colors.text }]}>{s.exam.introWords(counts('words'))}</Text>}
          {counts('grammar') > 0 && <Text style={[styles.line, { color: colors.text }]}>{s.exam.introGrammar(counts('grammar'))}</Text>}
          {counts('reading') > 0 && <Text style={[styles.line, { color: colors.text }]}>{s.exam.introReading(counts('reading'))}</Text>}
          {counts('speaking') > 0 && <Text style={[styles.line, { color: colors.text }]}>{s.exam.introSpeaking(counts('speaking'))}</Text>}
          <Text style={[styles.line, { color: colors.textMuted }]}>{s.exam.introRules}</Text>
          <Text style={[styles.line, { color: colors.text }]}>{s.exam.introPass(EXAM_PASS_PCT)}</Text>
        </Card>
        <ExamButton testID="exam-start" label={s.exam.start} onPress={start} />
        <ExamButton testID="exam-not-now" secondary label={s.exam.notNow} onPress={() => router.back()} />
      </View>,
      'intro',
    );
  }

  if (phase === 'result' && score) {
    // Points and % per skill, a link at the weak points (grammar: the most often missed
    // lessons; word, reading: back to the learn tab at this level).
    const skills = skillResults(score);
    const isWeak = (skill: ExamItem['skill']) => skills.some((r) => r.skill === skill && r.weak);
    const contentLang = sourceFor(source?.target ?? 'es');
    const lessonLinks = isWeak('grammar') ? weakLessons(results) : [];
    const grammarMissed = results.some((r) => r.item.kind === 'gap_mc' && !r.correct);
    const skillLabels: Record<ExamItem['skill'], string> = {
      words: s.exam.skillWords,
      grammar: s.exam.skillGrammar,
      reading: s.exam.skillReading,
      speaking: s.exam.skillSpeaking,
    };
    return shell(
      <ScrollView contentContainerStyle={styles.body}>
        <Card classicStyle={styles.card} boxStyle={styles.brutalCard}>
          <ResultBadge verdict testID="exam-verdict" correct={score.passed} label={score.passed ? s.exam.passedTitle(level) : s.exam.notYet} />
          <Text testID="exam-score" style={[styles.title, { color: colors.text }]}>
            {s.exam.score(score.correct, score.total, score.pct)}
          </Text>
          {!score.passed && <Text style={[styles.line, { color: colors.textMuted }]}>{s.exam.needPass(EXAM_PASS_PCT)}</Text>}
        </Card>
        {skills.length > 0 && (
          <Card classicStyle={styles.card} boxStyle={styles.brutalCard}>
            {skills.map((r) => (
              <ExamSkillRow key={r.skill} result={r} label={skillLabels[r.skill]} colors={colors} />
            ))}
          </Card>
        )}
        {lessonLinks.map((l) => {
          const topic = syllabusTopic(l.topicId, source?.target ?? 'es');
          return (
            <ExamButton
              key={l.topicId}
              testID={`exam-lesson-${l.topicId}`}
              secondary
              label={s.exam.skillReviewLesson(topic?.title[contentLang] ?? topic?.title.en ?? l.topicId)}
              onPress={() => router.push(`/grammar/${l.topicId}` as never)}
            />
          );
        })}
        {grammarMissed && (
          <Text testID="exam-missed-note" style={[styles.line, { color: colors.textMuted }]}>{s.exam.missedNote}</Text>
        )}
        {isWeak('words') && <ExamButton testID="exam-review-words" secondary label={s.exam.skillReviewWords} onPress={practiceWords} />}
        {!isWeak('words') && isWeak('reading') && (
          <ExamButton testID="exam-practice-sentences" secondary label={s.exam.skillPracticeSentences} onPress={practiceWords} />
        )}
        {score.passed && nextLevel && pcicItemsForLevel(nextLevel).length > 0 && (
          <ExamButton testID="exam-continue" label={s.exam.continueTo(nextLevel)} onPress={goNext} />
        )}
        {!score.passed && <ExamButton testID="exam-retry" label={s.exam.tryAgain} onPress={retry} />}
        <ExamButton testID="exam-exit" secondary label={s.exam.exit} onPress={() => router.back()} />
      </ScrollView>,
      'result',
    );
  }

  if (leaving) {
    return shell(
      <View style={styles.body}>
        <Card classicStyle={styles.card} boxStyle={styles.brutalCard}>
          <Text style={[styles.title, { color: colors.text }]}>{s.exam.leaveTitle}</Text>
          <Text style={[styles.line, { color: colors.textMuted }]}>{s.exam.leaveBody}</Text>
        </Card>
        <ExamButton testID="exam-leave" label={s.exam.leave} onPress={() => router.back()} />
        <ExamButton testID="exam-keep-going" secondary label={s.exam.keepGoing} onPress={() => setLeaving(false)} />
      </View>,
      'leave',
    );
  }

  return shell(
    <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <RoundHeader
        onExit={() => setLeaving(true)}
        exitTestID="exam-close"
        exitLabel={s.exam.leaveTitle}
        progress={{ done: index, total: exam.length }}
        progressTestID="exam-progress"
        center={
          <Text testID="exam-counter" style={[styles.counter, { color: colors.textMuted }]}>
            {s.exam.question(index + 1, exam.length)}
          </Text>
        }
        level={level}
        languagePair={pair}
        currentCard={exam[index] ? `exam:${level}:q${index + 1}:${exam[index].kind}` : undefined}
      />
      <DockSlotProvider host={dock}>
        {source && exam[index] && <ExamItemView key={index} item={exam[index]} source={source} onDone={answered} />}
      </DockSlotProvider>
      {dock.node}
    </KeyboardAvoidingView>,
    undefined,
    dock.bottomOffset,
  );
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
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: spacing.lg },
  close: { fontSize: fontSize.xl, fontWeight: fontWeight.bold },
  closeSpacer: { width: fontSize.xl },
  counter: { fontSize: fontSize.sm },
  track: { height: 8, borderRadius: radius.xs, marginHorizontal: spacing.lg, marginTop: spacing.sm, overflow: 'hidden' },
  fill: { height: '100%', borderRadius: radius.xs },
  brutalProgress: { marginHorizontal: spacing.lg, marginTop: spacing.sm },
});
