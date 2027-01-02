import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ScrollView } from 'react-native';
import { useLocalSearchParams } from 'expo-router';

import Colors from '@/constants/Colors';
import { useTheme } from '@/lib/ThemeContext';
import { getDb } from '@/lib/database';
import { useLearner } from '@/lib/learner';
import type { Level } from '@/data/words';
import { grammarKindCounts, type GrammarKind, type GrammarTopicData } from '@/lib/games/content';
import { GRAMMAR_PROGRESS_KEY, lessonFor, scoredKinds } from '@/lib/grammar/syllabus';
import { EXERCISE_IDS, exerciseIdsOf, practiceFor, type RoundKind } from '@/lib/grammar/lessonPractice';
import { betterBest, kindBestKey, kindProgressFromRows, kindRunKey, lessonScore } from '@/lib/grammar/lessonScore';
import { speakSequence, stopSpeaking } from '@/lib/speech';
import { lessonSpeechSegments } from '@/lib/mixedSpeech';
import { speechLang } from '@/lib/languages';
import { sourceFor } from '@/lib/languagePair';
import { countLearningToday } from '@/lib/learningDay';
import type { RoundStats } from '@/components/grammar/GrammarDrill';
import { useDockSlot } from '@/components/learn/DockSlot';
import { kindSeenKey, kindWeakKey, noteWeak } from '@/lib/grammar/kindRounds';
import { withTopicAliases } from '@/lib/grammar/topicAlias';
import { useLoadOnMount } from '@/lib/useLoadOnMount';
import { useSessionProgress } from '@/lib/useSessionProgress';
import { clearDrillResume, drillToResume, loadDrillResume, saveDrillResume } from '@/lib/drillResume';
import { localDateString } from '@/lib/usageStats';

export type Phase = 'lesson' | 'drill' | 'done' | 'test';
export type ProgressRow = { itemId: string; state: string; data: unknown };

// Buttons appear in this order, only for the kinds
// the lesson has items for.
export const KIND_ORDER: GrammarKind[] = ['choice', 'article', 'match', 'form', 'why', 'transform', 'spot', 'order', 'dictation', 'noun', 'opencloze', 'fix', 'bank', 'write'];

// one object, so a kind without a row does not change identity on every saved answer
const NONE_SEEN: Record<string, number> = {};
const countsIn = (rows: readonly ProgressRow[], key: string) => (rows.find((r) => r.itemId === key)?.data as Record<string, number> | undefined) ?? NONE_SEEN;

export function useGrammarTopic() {
  const { theme } = useTheme();
  const colors = Colors[theme];
  const { topic: topicId } = useLocalSearchParams<{ topic: string }>();
  const { refresh } = useLearner();

  const [learnedLang, setLearnedLang] = useState('es');
  const [contentLang, setContentLang] = useState('en');
  const [level, setLevel] = useState<Level>('A1');
  const { persistRow } = useSessionProgress();
  const [lesson, setLesson] = useState<GrammarTopicData | null>(null);
  const [phase, setPhase] = useState<Phase>('lesson');
  const [score, setScore] = useState<{ correct: number; total: number } | null>(null);
  // which kind the learner started (by its button); this goes into
  // GrammarDrill's `kinds` prop and into the progress-row key.
  const [drillKind, setDrillKind] = useState<GrammarKind>('choice');
  // the same for a lesson with its own practice: the exercise, table round or lesson test the learner started
  const [practiceId, setPracticeId] = useState<RoundKind>('pick');
  // id of the visible drill item, for the feedback context.
  const [drillItemId, setDrillItemId] = useState<string | undefined>(undefined);
  // Card-level resume: true once the saved practice has been read back (nothing is saved before that).
  const [drillResumeReady, setDrillResumeReady] = useState(false);
  // the Check / Next bar of the drill's type-in items docks above the keyboard (components/learn/DockSlot.tsx).
  const dock = useDockSlot(colors);
  // the lesson-body ScrollView remounts on a phase change; lib/grammar/scrollMemory.ts
  // keeps the position per topicId so it can be restored.
  const scrollRef = useRef<ScrollView>(null);
  // the V2 lesson's single (play → stop) button for reading lesson.speak
  // aloud; it stops on button press, on a phase change and on unmount.
  const [speaking, setSpeaking] = useState(false);
  // the lesson's progress rows (game_progress), from which each kind gets
  // its best finished round (best) and its abandoned round (run);
  // the lesson % is the average over ALL kinds (lib/grammar/lessonScore.ts), a kind not yet done counts as 0.
  const [progressRows, setProgressRows] = useState<ProgressRow[]>([]);
  // data for the round-end screen (memory only): the drill's stats, the
  // cumulative % from BEFORE the round.
  const [roundStats, setRoundStats] = useState<RoundStats | null>(null);
  const [prevPct, setPrevPct] = useState<number | null>(null);

  const load = useCallback(async () => {
    const db = getDb();
    const { target, source } = await refresh(['direction']);
    setLearnedLang(target);
    // The explanation language is the learner's own (the pair's source); a field without text in it falls back to English.
    setContentLang(sourceFor(target, source));
    const levelData = await db.getLevel();
    setLevel((levelData.level as Level) ?? 'A1');
    const loadedLesson = lessonFor(target, String(topicId)) ?? null;
    setLesson(loadedLesson);
    if (loadedLesson) {
      // the rows of a lesson merged into this one count as this lesson's (lib/grammar/topicAlias.ts)
      const progressRows = withTopicAliases(await db.getGameProgress(GRAMMAR_PROGRESS_KEY));
      // the kinds' best/run/old rows come from the same query.
      setProgressRows(progressRows);
      // if the app was closed during this practice, reopen in it (the round continues from the saved run).
      const counts = grammarKindCounts(loadedLesson);
      // A lesson with its own practice (lib/grammar/lessonPractice.ts) resumes in one of its exercises.
      const resume = await loadDrillResume(db);
      const own = practiceFor(target, String(topicId));
      if (own) {
        const kinds: readonly RoundKind[] = own.a2 ? [...exerciseIdsOf(own), ...own.a2.tables.map((tb) => tb.id as RoundKind)] : EXERCISE_IDS;
        const resumeId = drillToResume(resume, String(topicId), localDateString(), kinds);
        if (resumeId) {
          setPracticeId(resumeId);
          setPhase('drill');
        }
      } else {
        const resumeKind = drillToResume(resume, String(topicId), localDateString(), KIND_ORDER.filter((k) => counts[k] > 0));
        if (resumeKind) {
          setDrillKind(resumeKind);
          setPhase('drill');
        }
      }
    } else {
      setProgressRows([]);
    }
    setDrillResumeReady(true);
  }, [topicId, refresh]);

  useLoadOnMount(load);

  // while in the drill, save the practice; on leaving the lesson (lesson phase, done, unmount) clear it.
  useEffect(() => {
    if (!drillResumeReady) return;
    const db = getDb();
    const kind = practiceFor(learnedLang, String(topicId)) ? practiceId : drillKind;
    if (phase === 'drill') void saveDrillResume(db, { topicId: String(topicId), kind, day: localDateString() });
    else void clearDrillResume(db);
  }, [drillResumeReady, phase, drillKind, practiceId, learnedLang, topicId]);
  useEffect(
    () => () => {
      const db = getDb();
      void loadDrillResume(db).then((r) => (r?.topicId === String(topicId) ? clearDrillResume(db) : undefined));
    },
    [topicId]
  );

  // stop reading aloud on a phase change and on unmount too,
  // not only when the button is pressed. Because of the hook rules it must
  // come BEFORE the early return for a null `lesson`.
  useEffect(() => {
    if (phase !== 'lesson') return;
    return () => {
      stopSpeaking();
      setSpeaking(false);
    };
  }, [phase]);

  // the V2 lesson's `speak` field is cut into sections by the «...» markers
  // (no corpus guessing), and the button toggles play<->stop.
  const toggleLessonSpeech = () => {
    if (speaking) {
      stopSpeaking();
      setSpeaking(false);
      return;
    }
    const segments = lessonSpeechSegments(lesson!.speak, contentLang, learnedLang).map((seg) => ({
      text: seg.text,
      locale: speechLang(seg.lang),
      recordedWith: learnedLang === 'hu' ? ('hu' as const) : undefined,
    }));
    setSpeaking(true);
    speakSequence(segments, () => setSpeaking(false));
  };

  // writing the lesson's progress rows: local state + durable (game_progress).
  const saveRow = (itemId: string, state: string, data: unknown) => {
    setProgressRows((prev) => [...prev.filter((r) => r.itemId !== itemId), { itemId, state, data }]);
    persistRow(GRAMMAR_PROGRESS_KEY, itemId, state, data);
    // Every row saved here comes from an answered task (a drill step, a finished round, a lesson test), so it counts
    // for the daily streak (the data is kept, the app no longer shows it).
    void countLearningToday().catch(() => {
      // a failed write leaves the streak as it was
    });
  };
  // The lesson %: the average over ALL existing kinds, a kind not yet started counts as 0 (null: nothing done yet).
  // Provisional kinds do not pull the lesson % down (scoredKinds).
  const lessonScoreOf = (rows: ProgressRow[]) =>
    lessonScore(scoredKinds(lesson!).map((k) => kindProgressFromRows(rows, String(topicId), k)));

  // how many times each item of the current kind has been practised (itemId -> n): the next round takes the least practised
  const kindSeen = useMemo(
    () => countsIn(progressRows, kindSeenKey(String(topicId), drillKind)),
    [progressRows, topicId, drillKind]
  );
  // the items that went wrong lately: the hard ones of the next round. The answers of a round are kept until its end: the round on
  // screen must not change its order.
  const kindWeak = useMemo(() => countsIn(progressRows, kindWeakKey(String(topicId), drillKind)), [progressRows, topicId, drillKind]);
  const answersRef = useRef<Record<string, boolean>>({});
  useEffect(() => {
    answersRef.current = {};
  }, [phase, drillKind]);
  const noteAnswer = (id: string, right: boolean) => {
    answersRef.current[id] = right && answersRef.current[id] !== false;
  };

  const finish = async (correct: number, total: number, roundItemIds?: string[]) => {
    const answers = answersRef.current;
    setPrevPct(lessonScoreOf(progressRows));
    setScore({ correct, total });
    setPhase('done');
    // the row key is per kind (`${topic}:${kind}`), and it is only
    // written if this kind scored >=80% this time (see
    // doneGrammarTopicProgress: a kind only counts as done that way).
    const pct = total ? Math.round((correct / total) * 100) : 0;
    if (pct >= 80) {
      persistRow(GRAMMAR_PROGRESS_KEY, `${String(topicId)}:${drillKind}`, 'done', { correct, total });
    }
    // finished round: the better result overwrites the old one (a weaker one does not lower it),
    // and the abandoned round is deleted. A kind's % is its best round's result.
    const prevBest = kindProgressFromRows(progressRows, String(topicId), drillKind).best;
    saveRow(kindBestKey(String(topicId), drillKind), 'best', betterBest(prevBest, { correct, total }));
    saveRow(kindRunKey(String(topicId), drillKind), 'run', null);
    // the round's items become "practiced", right and wrong answers
    // both count; one write at the end of the round, not per item.
    if (roundItemIds && roundItemIds.length) {
      const updated = { ...kindSeen };
      for (const id of roundItemIds) updated[id] = (updated[id] ?? 0) + 1;
      saveRow(kindSeenKey(String(topicId), drillKind), 'seen', updated);
      const weak = noteWeak(kindWeak, answers);
      if (Object.keys(weak).length > 0 || Object.keys(kindWeak).length > 0) saveRow(kindWeakKey(String(topicId), drillKind), 'weak', weak);
    }
  };

  return {
    colors,
    loaded: drillResumeReady,
    topicId,
    learnedLang,
    contentLang,
    level,
    lesson,
    phase,
    setPhase,
    score,
    setScore,
    drillKind,
    setDrillKind,
    practiceId,
    setPracticeId,
    drillItemId,
    setDrillItemId,
    dock,
    scrollRef,
    speaking,
    kindSeen,
    kindWeak,
    noteAnswer,
    progressRows,
    roundStats,
    setRoundStats,
    prevPct,
    toggleLessonSpeech,
    saveRow,
    lessonScoreOf,
    finish,
  };
}
