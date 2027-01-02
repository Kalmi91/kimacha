import { useEffect, useMemo, useRef, useState, type ReactElement } from 'react';
import { ScrollView, StyleSheet } from 'react-native';
import { useRouter } from 'expo-router';

import ExamButton from '@/components/exam/ExamButton';
import { themedDockPad } from '@/components/grammar/Brutal';
import GrammarResult from '@/components/grammar/GrammarResult';
import { A2ExerciseView } from '@/components/grammar/practice/A2Views';
import { ExerciseView } from '@/components/grammar/practice/PracticeViews';
import type { ViewCtx } from '@/components/grammar/practice/viewKit';
import { usePracticeColors } from '@/components/grammar/practice/parts';
import { Text } from '@/components/KText';
import AnswerFeedbackBox from '@/components/grammar/AnswerFeedbackBox';
import RoundHeader from '@/components/RoundHeader';
import { closeOrCourse } from '@/lib/closeScreen';
import { t } from '@/lib/i18n';
import { examPassed } from '@/lib/exam/score';
import { useLearner } from '@/lib/learner';
import { speechLang } from '@/lib/languages';
import { drawTestRound, legacyKindsOf } from '@/lib/grammar/a2Practice';
import { LESSON_TEST_PASS_PCT, lessonTestFromRows, lessonTestKey, mergeLessonTestResult } from '@/lib/grammar/lessonTest';
import { topicLessonPercent } from '@/lib/grammar/lessonScore';
import { localDateString } from '@/lib/usageStats';
import {
  answerRound,
  currentId,
  drawRound,
  exerciseBestRow,
  finRow,
  isTableKind,
  legacyRowsAtRoundEnd,
  rightFromRows,
  rightRow,
  roundFinished,
  missedFromRows,
  missedRow,
  roundFromRows,
  roundRow,
  roundEntries,
  roundScore,
  tablePassDone,
  TABLE_ROUND_SIZE,
  type ChoiceItem,
  type ExerciseId,
  type LessonPractice,
  type PracticeItem,
  type RoundKind,
  type PracticeRound as Round,
  xpItemId,
} from '@/lib/grammar/lessonPractice';
import type { ContentLang } from '@/lib/grammar/lessonTypes';
import type { ProgressRow } from '@/lib/grammar/useGrammarTopic';
import { speak } from '@/lib/speech';
import { awardXpThen } from '@/lib/xpAward';
import { noteTask } from '@/lib/stepDetail';

// One round of one exercise of the lesson "Preterite or imperfect?": the queue (lib/grammar/lessonPractice.ts), the header with
// the segments, the counter with AGAIN / NEW, the item's view, and the round end. Every answer is saved at once: the right
// items, the unfinished round (so it resumes where it stopped, also after the app was closed), and at the round's end the
// rows the lesson already had for the old kinds (done tick, course %, lesson test unlock).

interface Props {
  practice: LessonPractice;
  /** An exercise, a table of the A2 lessons (`table1` ...) or their lesson test (`test`). */
  exerciseId: RoundKind;
  topicId: string;
  contentLang: ContentLang;
  /** The learned language: the lesson % at the round end is the course list's. */
  learnedLang: string;
  progressRows: ProgressRow[];
  /** The lesson hook's row writer: local state plus game_progress. */
  saveRow: (itemId: string, state: string, data: unknown) => void;
  /** X and "back to the lesson". */
  onClose: () => void;
  /** The title row drawn above the round end. */
  endHeader: ReactElement;
  feedback: { level: string; languagePair: string; card: string };
}

/** The answer being shown: the round before it was answered (the counter and the segments change at Next). */
interface Shown {
  key: string;
  id: string;
  ok: boolean;
  /** The verb of the table cell was shown: right or "I mistyped", the cell still comes back in the next round. */
  helped: boolean;
  before: Round;
}

/** A new round: the lesson test draws from every exercise, any other round from its own items (the previous round's misses, then unseen first). */
const freshRound = (practice: LessonPractice, kind: RoundKind, ids: string[], right: ReadonlySet<string>, missed: readonly string[] = []): Round =>
  kind === 'test' ? drawTestRound(practice, Date.now() % 2147483647) : drawRound(kind, ids, right, Date.now() % 2147483647, missed);

export default function PracticeRound({ practice, exerciseId, topicId, contentLang, learnedLang, progressRows, saveRow, onClose, endHeader, feedback }: Props) {
  const { g, colors } = usePracticeColors();
  const s = t();
  const router = useRouter();
  const scrollRef = useRef<ScrollView>(null);
  const byId = useMemo(() => roundEntries(practice, exerciseId), [practice, exerciseId]);
  const ids = useMemo(() => [...byId.keys()], [byId]);
  const isTest = exerciseId === 'test';
  // the right items of the exercise, grown in place at every right answer
  // (a table that is all done starts over, unless a round of it is still open)
  const [right] = useState(() => {
    const stored = rightFromRows(progressRows, topicId, exerciseId, new Set(ids));
    return tablePassDone(exerciseId, ids, stored) && !roundFromRows(progressRows, topicId, exerciseId, new Set(ids)) ? new Set<string>() : stored;
  });
  const [round, setRound] = useState<Round>(
    () =>
      (isTest ? null : roundFromRows(progressRows, topicId, exerciseId, new Set(ids))) ??
      freshRound(practice, exerciseId, ids, right, isTest ? [] : missedFromRows(progressRows, topicId, exerciseId, new Set(ids))),
  );
  const [shown, setShown] = useState<Shown | null>(null);
  const { strictAccents, refresh } = useLearner();
  useEffect(() => {
    refresh(['strictAccents']).catch(() => {
      // a failed read leaves the accent setting at its default (off)
    });
  }, [refresh]);

  const persist = (next: Round, id: string, ok: boolean) => {
    if (isTest) {
      // the lesson test of an A2 lesson: only the result row (as the lesson test of the other lessons), no coverage and no resume
      if (roundFinished(next)) {
        const { correct, total } = roundScore(next);
        const merged = mergeLessonTestResult(lessonTestFromRows(progressRows, topicId), correct, total, localDateString(), next.bad);
        saveRow(lessonTestKey(topicId), merged.passed ? 'passed' : 'failed', merged);
      }
      return;
    }
    if (ok) right.add(id);
    else if (isTableKind(exerciseId)) right.delete(id);
    // a table's row is written after a miss too: the first answer after a full table is what empties it
    if (ok || isTableKind(exerciseId)) {
      const row = rightRow(topicId, exerciseId, right, []);
      saveRow(row.itemId, row.state, row.data);
    }
    if (roundFinished(next)) {
      const cleared = roundRow(topicId, exerciseId, null);
      saveRow(cleared.itemId, cleared.state, cleared.data);
      const missedNow = missedRow(topicId, exerciseId, next.bad);
      saveRow(missedNow.itemId, missedNow.state, missedNow.data);
      const { correct, total } = roundScore(next);
      if (!isTableKind(exerciseId)) {
        const kinds = practice.a2 ? legacyKindsOf(exerciseId, practice.legacyKinds ?? []) : undefined;
        for (const row of legacyRowsAtRoundEnd(progressRows, topicId, exerciseId, correct, total, kinds)) saveRow(row.itemId, row.state, row.data);
        const bestRow = exerciseBestRow(progressRows, topicId, exerciseId, correct, total);
        saveRow(bestRow.itemId, bestRow.state, bestRow.data);
        if (practice.a2) {
          const fin = finRow(topicId, exerciseId);
          saveRow(fin.itemId, fin.state, fin.data);
        }
      }
    } else {
      const row = roundRow(topicId, exerciseId, next);
      saveRow(row.itemId, row.state, row.data);
    }
  };

  const report: ViewCtx['report'] = (ok, miss, spoken, helped = false) => {
    const id = currentId(round);
    if (shown || id === null) return;
    const counts = ok && !helped;
    const next = answerRound(round, counts, ok ? undefined : miss);
    setShown({ key: `${id}@${round.n}`, id, ok, helped, before: round });
    setRound(next);
    persist(next, id, counts);
    speak(spoken, speechLang('es'));
    noteTask(topicId, `${exerciseId}:${id}`, counts, { lang: learnedLang, question: miss?.prompt, given: counts ? undefined : miss?.given, correct: miss?.correct, lookedUp: helped });
    if (ok) awardXpThen('grammar', xpItemId(topicId, exerciseId, id), () => undefined);
  };
  const next = () => {
    setShown(null);
    scrollRef.current?.scrollTo?.({ y: 0, animated: false });
  };
  // "I mistyped": the answer counts as right and the round moves on
  const mistyped = () => {
    if (!shown || shown.ok) return;
    const fixed = answerRound(shown.before, !shown.helped);
    setRound(fixed);
    persist(fixed, shown.id, !shown.helped);
    awardXpThen('grammar', xpItemId(topicId, exerciseId, shown.id), () => undefined);
    next();
  };

  if (!shown && roundFinished(round)) {
    const { correct, total } = roundScore(round);
    const pct = topicLessonPercent(progressRows, learnedLang, topicId) ?? 0;
    if (isTest) {
      const passed = examPassed(correct, total);
      return (
        <GrammarResult
          correct={correct}
          total={total}
          scoreTestID="lesson-test-score"
          misses={round.misses}
          header={endHeader}
          onRetake={() => setRound(freshRound(practice, exerciseId, ids, right))}
          onBack={() => closeOrCourse(router)}
          retakeTestID="lesson-test-retry"
          backTestID="lesson-test-back-syllabus"
          middle={<ExamButton testID="grammar-back-to-lesson" secondary label={s.tableDeck.backToLesson} onPress={onClose} />}
        >
          <AnswerFeedbackBox verdict correct={passed} badgeTestID="lesson-test-verdict" badgeLabel={passed ? s.lessonTest.verdictPassed : s.exam.notYet} />
          {passed ? null : <Text style={[styles.note, { color: g.mu }]}>{s.exam.needPass(LESSON_TEST_PASS_PCT)}</Text>}
        </GrammarResult>
      );
    }
    // a table goes on with its next cells (all of them again once every one is done)
    const doneCells = rightFromRows(progressRows, topicId, exerciseId, new Set(ids)).size;
    const nextSize = Math.min(TABLE_ROUND_SIZE, doneCells >= ids.length ? ids.length : ids.length - doneCells);
    return (
      <GrammarResult
        correct={correct}
        total={total}
        misses={round.misses}
        header={endHeader}
        retakeLabel={isTableKind(exerciseId) ? s.grammar.nextWords(nextSize) : undefined}
        onRetake={() => {
          if (tablePassDone(exerciseId, ids, right)) right.clear();
          setRound(freshRound(practice, exerciseId, ids, right, round.bad));
        }}
        onBack={() => closeOrCourse(router)}
        middle={<ExamButton testID="grammar-back-to-lesson" secondary label={s.tableDeck.backToLesson} onPress={onClose} />}
      >
        <Text style={[styles.note, { color: g.mu }]}>{correct / total >= 0.8 ? s.grammar.doneGood : s.grammar.doneAgain}</Text>
        {isTableKind(exerciseId) ? null : (
          <Text testID="grammar-lesson-percent" style={[styles.note, { color: g.mu }]}>
            {s.grammar.lessonPercent(pct)}
          </Text>
        )}
      </GrammarResult>
    );
  }

  const view = shown?.before ?? round;
  const id = shown ? shown.id : currentId(round);
  const entry = id ? byId.get(id) : undefined;
  if (!id || !entry) return null;
  const item = entry.item;
  const again = view.bad.includes(id) || (view.again ?? []).includes(id);
  const ctx: ViewCtx = { practice, contentLang, strict: strictAccents, seed: round.seed, report, next, mistyped };
  return (
    <ScrollView
      ref={scrollRef}
      testID="grammar-drill-scroll"
      style={{ backgroundColor: colors.background }}
      contentContainerStyle={[styles.body, themedDockPad(g)]}
      keyboardShouldPersistTaps="handled"
    >
      <RoundHeader
        onExit={onClose}
        exitTestID="grammar-back"
        progress={{ done: Math.min(view.n, view.size), total: view.size }}
        progressTestID="grammar-drill-segments"
        level={feedback.level}
        languagePair={feedback.languagePair}
        currentCard={`${feedback.card}:${id}`}
      />
      <Text testID="grammar-drill-progress" style={[styles.counter, { color: g.mu }]}>
        {/* the asked items (a miss is not asked again); an old saved round may hold a re-queued extra, hence the cap */}
        {s.games.grammarChoice.progress(Math.min(view.n + 1, view.size), view.size)}
        {again ? <Text testID="practice-again" style={styles.bold}>{` · ${s.grammar.practice.again}`}</Text> : null}
        {!again && (item as ChoiceItem).isNew ? <Text testID="practice-new" style={styles.bold}>{` · ${s.grammar.practice.newItem}`}</Text> : null}
      </Text>
      {practice.a2 ? (
        <A2ExerciseView key={shown?.key ?? `${id}@${round.n}`} view={entry.view} item={item} ctx={ctx} />
      ) : (
        <ExerciseView key={shown?.key ?? `${id}@${round.n}`} exercise={entry.view as ExerciseId} item={item as PracticeItem} ctx={ctx} />
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  body: { padding: 20, gap: 12, paddingBottom: 60 },
  counter: { fontSize: 12, marginTop: 6 },
  bold: { fontWeight: '700' },
  note: { fontSize: 15, textAlign: 'center' },
});
