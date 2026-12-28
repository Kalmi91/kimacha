import { useCallback, useMemo, useState } from 'react';
import { Pressable, ScrollView, View } from 'react-native';
import { Text } from '@/components/KText';
import { useFocusEffect, useRouter } from 'expo-router';

import { useGrammarColors } from '@/lib/grammarColors';
import { t } from '@/lib/i18n';
import type { Lang } from '@/lib/languagePair';
import { closeOrCourse } from '@/lib/closeScreen';
import { grammarKindCounts } from '@/lib/games/content';
import type { ContentLang } from '@/lib/grammar/lessonTypes';
import { syllabusTopic } from '@/lib/grammar/syllabus';
import { kindPercent, kindProgressFromRows, kindRunKey, runSummary, type KindRun } from '@/lib/grammar/lessonScore';
import { askedTableCellsForLesson, tableDrillCells, wordCellsForLesson, WORD_DECK_MIN_CARDS } from '@/lib/grammar/tableDeck';
import { kindRoundSize } from '@/lib/grammar/kindRounds';
import { TRANSFORM_ROUND_SIZE } from '@/lib/grammar/transformRounds';
import { ARTICLE_ROUND_SIZE, isArticleLesson } from '@/lib/grammar/nounArticles';
import { LESSON_TEST_PASS_PCT, lessonTestFromRows, lessonTestKey, lessonTestSize, lessonTestUnlocked } from '@/lib/grammar/lessonTest';
import { KIND_ORDER, useGrammarTopic } from '@/lib/grammar/useGrammarTopic';
import { getScrollY, setScrollY } from '@/lib/grammar/scrollMemory';
import { LessonGlossProvider } from '@/components/grammar/LessonGloss';
import GrammarDrill from '@/components/grammar/GrammarDrill';
import XpChip from '@/components/XpChip';
import { awardReadingXp, awardXpThen } from '@/lib/xpAward';
import { onActiveMinute } from '@/lib/usageTimer';
import GrammarRoundEnd from '@/components/grammar/GrammarRoundEnd';
import ToExercisesButton from '@/components/grammar/ToExercisesButton';
import LessonBody from '@/components/grammar/LessonBody';
import SoundBackLinks from '@/components/grammar/sounds/SoundBackLinks';
import SoundBoard from '@/components/grammar/sounds/SoundBoard';
import LessonTest from '@/components/grammar/LessonTest';
import A2Lesson from '@/components/grammar/practice/A2Lesson';
import PracticeLesson from '@/components/grammar/practice/PracticeLesson';
import PracticeRound from '@/components/grammar/practice/PracticeRound';
import { A2_TEST_SIZE } from '@/lib/grammar/a2Practice';
import { exercisesFinished, practiceFor } from '@/lib/grammar/lessonPractice';
import ScreenFeedback from '@/lib/screenFeedback';
import FitText from '@/components/FitText';
import SpeakButton from '@/components/SpeakButton';
import { BrutalBox, Sticker, themedDockPad, softTitleStyle, softCaseStyle } from '@/components/grammar/Brutal';
import { accentColor } from '@/components/grammar/Themed';
import { DockSlotProvider } from '@/components/learn/DockSlot';
import { styles } from '@/components/grammar/GrammarTopic.styles';
import { FEEDBACK_CORNER_CLEAR } from '@/components/learn/pcicStyles';

// How much of the first exercise button must be in view before the jump button goes away.
const JUMP_MARGIN = 40;

// One grammar lesson: the rule first, then the practice.
//
// The lesson READS (rule, the exceptions block; the words of a task are tapped in the task itself),
// and only then drills, because the Game tab's
// grammar-choice already covers "drill first, explanation after" and the point
// of the course is the other order: understand, then check.


// The lesson's one 💬 button sits outside the phase switch below: the card id is `grammar:<topic>:<phase>`.
// The test phase is the exception, its card carries the question's part and lives in LessonTest.
export default function GrammarLessonScreen() {
  const topic = useGrammarTopic();
  const { topicId, level, contentLang, learnedLang, lesson, phase, score } = topic;
  const feedbackPhase = !lesson
    ? 'soon'
    : phase === 'test'
      ? null
      : phase === 'drill'
        ? null // the drill's round header carries its own 💬
        : phase === 'done' && score
          ? 'done'
          : 'lesson';
  return (
    <>
      <LessonGlossProvider lesson={lesson} learnedLang={learnedLang} contentLang={contentLang}>
        <GrammarLessonPhases topic={topic} />
      </LessonGlossProvider>
      {feedbackPhase ? (
        <ScreenFeedback
          level={level}
          languagePair={`${contentLang}→${learnedLang}`}
          currentCard={`grammar:${topicId}:${feedbackPhase}`}
        />
      ) : null}
    </>
  );
}

function GrammarLessonPhases({ topic }: { topic: ReturnType<typeof useGrammarTopic> }) {
  const {
    colors,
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
    progressRows,
    roundStats,
    setRoundStats,
    prevPct,
    toggleLessonSpeech,
    saveRow,
    lessonScoreOf,
    finish,
  } = topic;
  // the XP the last right drill answer gave (FB591), shown while that item is on screen
  const [, setEarned] = useState<{ id: string; points: number } | null>(null);
  // FB750: 0.5 XP for every active minute spent on the lesson (reading) view, only while this screen is focused
  // where the exercises start on the lesson page: until they are in view, a docked button jumps there
  const [exercisesY, setExercisesY] = useState<number | null>(null);
  const [viewHeight, setViewHeight] = useState(0);
  const [exercisesSeen, setExercisesSeen] = useState(false);
  const seenAt = (y: number, top: number | null, height: number) => top !== null && y + height > top + JUMP_MARGIN;
  const reading = phase === 'lesson' && !!lesson;
  useFocusEffect(
    useCallback(() => {
      if (!reading) return undefined;
      return onActiveMinute(() => {
        awardReadingXp().catch(() => undefined);
      });
    }, [reading]),
  );
  // a stable array: GrammarDrill's round memo and its onItemChange effect depend on `kinds`.
  const drillKinds = useMemo(() => [drillKind], [drillKind]);
  const g = useGrammarColors();
  const s = t();
  const router = useRouter();

  const entry = syllabusTopic(String(topicId), learnedLang);

  if (!lesson) {
    return (
      <View style={[styles.container, { backgroundColor: colors.background }]}>
        <View style={styles.header}>
          <Pressable accessibilityRole="button" accessibilityLabel={s.a11y.back} onPress={() => closeOrCourse(router)} hitSlop={12}>
            <Text style={[styles.back, { color: colors.text }]}>←</Text>
          </Pressable>
          <FitText variant="title" base={17} maxLines={2} reserve={100 + FEEDBACK_CORNER_CLEAR} style={[styles.title, { color: colors.text }]}>
            {entry?.title[contentLang] ?? entry?.title.en ?? String(topicId)}
          </FitText>
          <View style={styles.cornerClear} />
        </View>
        {topic.loaded ? <Text style={[styles.empty, { color: colors.tabIconDefault }]}>{s.grammar.soonLong}</Text> : null}
      </View>
    );
  }

  // title is Record<en/es,string>-like in both schemas, but
  // LessonV2's Lang4 does not allow an arbitrary string index, hence the cast.
  const lessonTitle = (lesson.title as Record<string, string>)[contentLang] ?? lesson.title.en;
  // a button only for the kinds that have items in the lesson
  // (e.g. hay-estar gets no conjugation button, since it has no form item).
  const kindCounts = grammarKindCounts(lesson);
  const availableKinds = KIND_ORDER.filter((k) => kindCounts[k] > 0);
  // the deck button only where the lesson actually
  // has a conjugation table (lib/grammar/tableDeck.ts already excludes the
  // reference GridTables and vosotros rows).
  const tableDeckCells = askedTableCellsForLesson(lesson, learnedLang);
  // a lesson with `verbChips` tables shows the deck button directly under that card (filled), not at the bottom
  const chipsButton = tableDeckCells.length > 0 && lesson.body.some((b) => b.kind === 'table' && b.verbChips);
  // a table-less lesson gets a word-deck
  // instead, built from its own vocabulary; only shown at >= 8 cards, and
  // never alongside the table-deck button (no two buttons).
  // In es→en it is built from the English vocabulary; with too few words there is no button.
  const wordDeckCells = tableDeckCells.length === 0 ? wordCellsForLesson(lesson, learnedLang) : [];
  // the end-of-lesson test's own row, not part of the lesson %.
  const lessonTestResult = lessonTestFromRows(progressRows, String(topicId));
  // a lesson with its own practice (lib/grammar/lessonPractice.ts) has its own lesson page and rounds
  const practice = practiceFor(learnedLang, String(topicId));
  // an A2 lesson's test is also open once each of its 6 exercises has been finished (its own rule, as its exercises replace the old kinds)
  const testReady = lessonTestUnlocked(lesson, progressRows, String(topicId)) || (!!practice?.a2 && exercisesFinished(progressRows, practice));
  const testSize = practice?.a2 ? A2_TEST_SIZE : lessonTestSize(lesson, learnedLang, contentLang);
  const startTest = () => {
    if (practice?.a2) setPracticeId('test');
    setPhase('test');
  };

  // on the brutalist palette the back button sits in a box, the title is uppercase, the level is a sticker.
  const header = g.brutal ? (
    <View style={styles.header}>
      <BrutalBox
        testID="grammar-back"
        accessibilityLabel={s.a11y.back}
        boxStyle={styles.brutalBack}
        onPress={() => (phase === 'lesson' ? closeOrCourse(router) : setPhase('lesson'))}
      >
        <Text style={[styles.back, { color: g.ink }]}>←</Text>
      </BrutalBox>
      {/* a long (Spanish) title wraps onto two lines and shrinks in steps,
          instead of being cut off with "...". */}
      <FitText variant="title" base={17} maxLines={2} reserve={150 + FEEDBACK_CORNER_CLEAR} caps style={[styles.title, styles.brutalTitle, { color: g.ink }, softTitleStyle(g)]}>
        {lessonTitle}
      </FitText>
      <Sticker label={lesson.level} fill="a" rotate={5} />
      <View style={styles.cornerClear} />
    </View>
  ) : (
    <View style={styles.header}>
      <Pressable accessibilityRole="button" accessibilityLabel={s.a11y.back} onPress={() => (phase === 'lesson' ? closeOrCourse(router) : setPhase('lesson'))} hitSlop={12}>
        <Text style={[styles.back, { color: colors.text }]}>←</Text>
      </Pressable>
      <FitText variant="title" base={17} maxLines={2} reserve={130 + FEEDBACK_CORNER_CLEAR} style={[styles.title, { color: colors.text }]}>
        {lessonTitle}
      </FitText>
      <Text style={[styles.levelTag, { color: colors.tintText }]}>{lesson.level}</Text>
      <View style={styles.cornerClear} />
    </View>
  );
  // the title color on the brutalist palette is ink (the filled a / b colors are unreadable as text on paper).
  const accentText = accentColor(g, colors.tintText);

  // main button: on the brutalist palette the filled box, on classic today's button.
  const lessonButton = (testID: string, label: string, onPress: () => void, filled: boolean, first: boolean, disabled = false) =>
    g.brutal ? (
      <BrutalBox
        testID={testID}
        fill={filled ? 'a' : 'paper'}
        dashed={disabled}
        disabled={disabled}
        style={[styles.brutalBtnWrap, first && styles.startBtn]}
        boxStyle={styles.brutalBtn}
        onPress={onPress}
      >
        <Text style={[styles.brutalBtnText, { color: disabled ? g.mu : filled ? g.onFill : g.ink }, softTitleStyle(g)]}>{label}</Text>
      </BrutalBox>
    ) : (
      <Pressable
        testID={testID}
        disabled={disabled}
        style={[
          styles.btn,
          first && styles.startBtn,
          filled ? { backgroundColor: colors.tint } : { borderWidth: 1.5, borderColor: colors.tint },
          disabled && { opacity: 0.5 },
        ]}
        onPress={onPress}
      >
        <Text style={[styles.btnText, filled ? { color: colors.onTint } : { color: colors.tintText }]}>{label}</Text>
      </Pressable>
    );

  // the lesson test's passed note, its button and its note (the button unlocks as ever, from the kinds' rows)
  const testBlock = (
    <>
      {lessonTestResult?.passed ? (
        <Text testID="grammar-test-passed" style={[styles.testPassedNote, { color: g.brutal ? g.ink : colors.successText }]}>
          ✓ {s.lessonTest.passedBest(lessonTestResult.best)}
        </Text>
      ) : null}
      {testSize > 0 ? (
        <>
          {lessonButton('grammar-lesson-start-lessontest', s.lessonTest.take, startTest, testReady, true, !testReady)}
          <Text testID="grammar-lessontest-note" style={[styles.lessonTestNote, { color: g.brutal ? g.mu : colors.tabIconDefault }]}>
            {testReady ? s.lessonTest.rules(testSize, LESSON_TEST_PASS_PCT) : s.lessonTest.finishFirst}
          </Text>
        </>
      ) : null}
    </>
  );

  if (phase === 'test' && !practice?.a2) {
    return (
      <View style={[styles.container, { backgroundColor: colors.background }]}>
        <LessonTest
          lesson={lesson}
          topicId={String(topicId)}
          learnedLang={learnedLang}
          contentLang={contentLang}
          level={level}
          previous={lessonTestResult}
          onSave={(r) => saveRow(lessonTestKey(String(topicId)), r.passed ? 'passed' : 'failed', r)}
          onBackToSyllabus={() => closeOrCourse(router)}
          onLeave={() => setPhase('lesson')}
        />
      </View>
    );
  }

  // an A2 lesson's test is a round of its own practice (PracticeRound, exercise `test`)
  if (phase === 'drill' || (phase === 'test' && practice?.a2)) {
    return (
      <View style={[styles.container, { backgroundColor: colors.background }]}>
        <DockSlotProvider host={dock}>
          {/* the drill's own round header (X, bar, XP chip, 💬) is the only header here, in every skin. */}
          {/* the lesson drill runs through the `drillKind` kind
              (the buttons start each kind separately); the Game tab's grammar-choice,
              lacking the `kinds` prop, still gets only its gap/mark round as before. */}
          {practice ? (
            <PracticeRound
              key={practiceId}
              practice={practice}
              exerciseId={practiceId}
              topicId={String(topicId)}
              contentLang={contentLang as ContentLang}
              learnedLang={learnedLang}
              progressRows={progressRows}
              saveRow={saveRow}
              onClose={() => setPhase('lesson')}
              endHeader={header}
              feedback={{ level, languagePair: `${contentLang}→${learnedLang}`, card: `grammar:${topicId}:drill` }}
            />
          ) : (
          <GrammarDrill
            topic={lesson}
            learnedLang={learnedLang}
            contentLang={contentLang}
            onFinish={finish}
            kinds={drillKinds}
            transformSeen={kindSeen}
            kindSeen={kindSeen}
            onItemChange={setDrillItemId}
            onAnswer={(id, ok) => ok && awardXpThen('grammar', id, (points) => setEarned({ id, points }))}
            onRoundStats={setRoundStats}
            onClose={() => setPhase('lesson')}
            feedback={{ level, languagePair: `${contentLang}→${learnedLang}`, currentCard: `grammar:${topicId}:drill${drillItemId ? `:${drillItemId}` : ''}` }}
            // an abandoned round continues from where it left off; it is saved
            // after every answered item.
            resume={kindProgressFromRows(progressRows, String(topicId), drillKind).run ?? undefined}
            onProgress={(p) => saveRow(kindRunKey(String(topicId), drillKind), 'run', p satisfies KindRun)}
          />
          )}
        </DockSlotProvider>
        {dock.node}
      </View>
    );
  }

  if (phase === 'done' && score) {
    return (
      <GrammarRoundEnd
        topicId={String(topicId)}
        learnedLang={learnedLang}
        score={score}
        progressRows={progressRows}
        roundStats={roundStats}
        prevPct={prevPct}
        header={header}
        lessonScoreOf={lessonScoreOf}
        setPhase={setPhase}
        setScore={setScore}
      />
    );
  }

  if (practice?.a2) {
    return (
      <A2Lesson
        practice={practice}
        topicId={String(topicId)}
        contentLang={contentLang as ContentLang}
        learnedLang={learnedLang}
        header={header}
        progressRows={progressRows}
        speaking={speaking}
        onToggleSpeech={toggleLessonSpeech}
        scrollRef={scrollRef}
        testBlock={testBlock}
        onStart={(kind) => {
          setPracticeId(kind);
          setPhase('drill');
        }}
      />
    );
  }

  if (practice) {
    return (
      <PracticeLesson
        practice={practice}
        topicId={String(topicId)}
        contentLang={contentLang as ContentLang}
        learnedLang={learnedLang}
        tables={lesson.body.filter((b) => b.kind === 'table')}
        header={header}
        progressRows={progressRows}
        speaking={speaking}
        onToggleSpeech={toggleLessonSpeech}
        scrollRef={scrollRef}
        testBlock={testBlock}
        onStart={(id) => {
          setPracticeId(id);
          setPhase('drill');
        }}
      />
    );
  }

  // only the next exercise is a filled button: the first kind that has no finished round yet
  const nextKind = availableKinds.find((k) => {
    const p = kindProgressFromRows(progressRows, String(topicId), k);
    return p.best === null && p.legacy === null;
  });

  return (
    <View style={[styles.container, { backgroundColor: colors.background }]}>
      {header}
      <View testID="lesson-reading-xp">
        <XpChip />
      </View>
      <ScrollView
        ref={scrollRef}
        contentContainerStyle={[styles.body, themedDockPad(g)]}
        onLayout={(e) => {
          const h = e.nativeEvent.layout.height;
          setViewHeight(h);
          setExercisesSeen(seenAt(getScrollY(String(topicId)), exercisesY, h));
        }}
        onScroll={(e) => {
          const y = e.nativeEvent.contentOffset.y;
          setScrollY(String(topicId), y);
          setExercisesSeen(seenAt(y, exercisesY, viewHeight));
        }}
        scrollEventThrottle={100}
        onContentSizeChange={() => scrollRef.current?.scrollTo({ y: getScrollY(String(topicId)), animated: false })}
      >
        {/* the body blocks alternate with the rule/more prose, and
            lesson.speak is read aloud with a single play<->stop button. */}
        <Text style={[styles.sectionLabel, { color: accentText }, softCaseStyle(g)]}>{s.grammar.ruleLabel}</Text>
        <SpeakButton
          testID="speakToggle"
          speaking={speaking}
          style={styles.readRow}
          brutalStyle={styles.readRowBrutal}
          iconStyle={styles.speak}
          labelStyle={[styles.readLabel, { color: accentText }]}
          label={s.grammar.readAloud}
          onPress={toggleLessonSpeech}
          hitSlop={10}
        />
        <LessonBody
          blocks={lesson.body}
          contentLang={contentLang as ContentLang}
          learnedLang={learnedLang}
          afterChips={
            chipsButton
              ? lessonButton('grammar-start-tabledeck', s.grammar.practiceTable(tableDeckCells.length), () => router.push(`/grammar/deck/${topicId}` as never), true, true)
              : undefined
          }
          soundBoard={lesson.body.some((b) => b.kind === 'sounds') ? <SoundBoard lang={learnedLang as Lang} contentLang={contentLang as ContentLang} /> : undefined}
          renderTableDrill={(tables, index) => {
            // a tableDrill block: a group's own deck (only these tables' cells); the bottom button keeps the whole lesson.
            const n = tableDrillCells(tableDeckCells, tables).length;
            const open = () => router.push(`/grammar/deck/${topicId}?tables=${tables.join(',')}` as never);
            return n > 0 ? lessonButton(`grammar-start-tabledrill-${index}`, s.grammar.practiceTableGroup(n), open, false, false) : null;
          }}
        />
        <SoundBackLinks lang={learnedLang as Lang} topic={String(topicId)} contentLang={contentLang as ContentLang} />

        {/* one button per kind, so that sentences / matching / conjugation can be
            started separately, not the whole lesson at once.
            Under the button the kind's OWN %, with the same lessonPercent
            logic that gives the cumulative number on the Done screen. */}
        {testBlock}
        <View
          testID="lesson-exercises"
          style={styles.exercises}
          onLayout={(e) => {
            const top = e.nativeEvent.layout.y;
            setExercisesY(top);
            setExercisesSeen(seenAt(getScrollY(String(topicId)), top, viewHeight));
          }}
        >
          {availableKinds.map((kind, i) => {
            // for an abandoned round "3/10 · 30%" (an unanswered item counts 0), otherwise the
            // kind's best round; the better result overwrites the old one (lib/grammar/lessonScore.ts).
            const kindProg = kindProgressFromRows(progressRows, String(topicId), kind);
            const runInfo = kindProg.run ? runSummary(kindProg.run) : null;
            const kindPct = kindPercent(kindProg);
            // a big pool is played in parts: "6 / 12"
            const roundSize = kindRoundSize(kind, kindCounts[kind], learnedLang);
            const count = roundSize < kindCounts[kind] ? `${roundSize} / ${kindCounts[kind]}` : kindCounts[kind];
            return (
              <View key={kind}>
                {lessonButton(
                  `grammar-start-${kind}`,
                  kind === 'choice'
                      ? s.grammar.startChoice(count)
                      : kind === 'article'
                        ? (learnedLang === 'de' ? s.grammar.startArticleDe : s.grammar.startArticle)(isArticleLesson(String(topicId)) ? Math.min(kindCounts.article, ARTICLE_ROUND_SIZE) : kindCounts.article)
                      : kind === 'match'
                        ? s.grammar.startMatch(kindCounts.match)
                        : kind === 'form'
                          ? s.grammar.startForm(count)
                          : kind === 'why'
                            ? s.grammar.startWhy(count)
                            : kind === 'spot'
                              ? s.grammar.startSpot(kindCounts.spot)
                              : kind === 'order'
                                ? s.grammar.startOrder(count)
                                : kind === 'dictation'
                                  ? s.grammar.startDictation(kindCounts.dictation)
                                  : kind === 'write'
                                    ? s.grammar.startWrite(kindCounts.write)
                                    : kind === 'noun'
                                      ? s.grammar.startNoun(kindCounts.noun)
                                      : kind === 'opencloze'
                                        ? s.grammar.startCloze(count)
                                        : kind === 'fix'
                                          ? s.grammar.startFix(count)
                                          : kind === 'bank'
                                            ? s.grammar.startBank(count)
                                            : kindCounts.transform > TRANSFORM_ROUND_SIZE
                                      ? s.grammar.startTransformRound(TRANSFORM_ROUND_SIZE, kindCounts.transform)
                                      : s.grammar.startTransform(count),
                  () => {
                    setDrillKind(kind);
                    setPhase('drill');
                  },
                  kind === nextKind,
                  i === 0
                )}
                {runInfo || kindPct !== null ? (
                  <Text testID={`grammar-kind-percent-${kind}`} style={[styles.kindPercentNote, { color: colors.tabIconDefault }]}>
                    {runInfo ? s.grammar.runProgress(runInfo.answered, runInfo.of, runInfo.percent) : s.grammar.lessonPercent(kindPct as number)}
                  </Text>
                ) : null}
              </View>
            );
          })}
        </View>

        {/* the deck button only where the lesson has
            a conjugation table; outlined, to read as an optional extra next
            to the per-kind drill buttons above. */}
        {chipsButton ? null : tableDeckCells.length > 0 ? (
          lessonButton(
            'grammar-start-tabledeck',
            s.grammar.practiceTable(tableDeckCells.length),
            () => router.push(`/grammar/deck/${topicId}` as never),
            false,
            availableKinds.length === 0
          )
        ) : wordDeckCells.length >= WORD_DECK_MIN_CARDS ? (
          // same deck screen, the word-source variant.
          lessonButton(
            'grammar-start-worddeck',
            s.grammar.practiceWords(wordDeckCells.length),
            () => router.push(`/grammar/deck/${topicId}` as never),
            false,
            availableKinds.length === 0
          )
        ) : null}
      </ScrollView>
      {exercisesY !== null && viewHeight > 0 && !exercisesSeen && availableKinds.length > 0 ? (
        <ToExercisesButton scrollRef={scrollRef} y={exercisesY - JUMP_MARGIN} />
      ) : null}
    </View>
  );
}
