import { memo, useCallback, useEffect, useMemo, useState } from 'react';
import { Pressable, ScrollView, View } from 'react-native';
import { Text } from '@/components/KText';
import { useFocusEffect, useRouter } from 'expo-router';

import { useGrammarColors } from '@/lib/grammarColors';
import { t } from '@/lib/i18n';
import { closeOrCourse } from '@/lib/closeScreen';
import { normalizeWordToken } from '@/data/words';
import { cumulativeCorpusWordIds, grammarKindCounts, type GrammarGapItem, type GrammarItem } from '@/lib/games/content';
import { buildGlossMap } from '@/lib/games/gloss';
import { exerciseWordCount, exerciseWords, type ExerciseWord } from '@/lib/grammar/exerciseWords';
import { formGlosses } from '@/lib/grammar/formGlosses';
import type { ContentLang } from '@/lib/grammar/lessonTypes';
import { syllabusTopic } from '@/lib/grammar/syllabus';
import { kindPercent, kindProgressFromRows, kindRunKey, runSummary, type KindRun } from '@/lib/grammar/lessonScore';
import { askedTableCellsForLesson, wordCellsForLesson, WORD_DECK_MIN_CARDS } from '@/lib/grammar/tableDeck';
import { TRANSFORM_ROUND_SIZE } from '@/lib/grammar/transformRounds';
import { ARTICLE_ROUND_SIZE, isArticleLesson } from '@/lib/grammar/nounArticles';
import { LESSON_TEST_PASS_PCT, lessonTestFromRows, lessonTestKey, lessonTestSize, lessonTestUnlocked } from '@/lib/grammar/lessonTest';
import { KIND_ORDER, useGrammarTopic } from '@/lib/grammar/useGrammarTopic';
import { getScrollY, setScrollY } from '@/lib/grammar/scrollMemory';
import { speak } from '@/lib/speech';
import { speechLang } from '@/lib/languages';
import GlossText from '@/components/games/GlossText';
import { LessonGlossProvider, useLessonGloss } from '@/components/grammar/LessonGloss';
import GrammarDrill from '@/components/grammar/GrammarDrill';
import XpChip from '@/components/XpChip';
import { awardReadingXp, awardXpThen } from '@/lib/xpAward';
import { onActiveMinute } from '@/lib/usageTimer';
import GrammarRoundEnd from '@/components/grammar/GrammarRoundEnd';
import LessonBody from '@/components/grammar/LessonBody';
import LessonTest from '@/components/grammar/LessonTest';
import ScreenFeedback from '@/lib/screenFeedback';
import FitText from '@/components/FitText';
import SpeakButton from '@/components/SpeakButton';
import { BrutalBox, Card, Sticker, themedDockPad, softTitleStyle, softCaseStyle } from '@/components/grammar/Brutal';
import { accentColor } from '@/components/grammar/Themed';
import { DockSlotProvider } from '@/components/learn/DockSlot';
import { styles } from '@/components/grammar/GrammarTopic.styles';
import { FEEDBACK_CORNER_CLEAR } from '@/components/learn/pcicStyles';

// One grammar lesson: the rule first, then the practice.
//
// The lesson READS (rule, the exceptions block, worked examples you can tap for
// meaning and hear spoken), and only then drills, because the Game tab's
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

// FB724: the collapsible "Words in the exercises" list, closed by default. Its open state lives here,
// so a toggle redraws only this section, not the whole lesson page.
// Groups by letter, mounted one per tick so the first appears at once.
const ExerciseWordGroup = memo(function ExerciseWordGroup({
  text,
  glosses,
  learnedLang,
  textColor,
}: {
  text: string;
  glosses: NonNullable<ReturnType<typeof buildGlossMap>>;
  learnedLang: Parameters<typeof buildGlossMap>[1]['learnedLang'];
  textColor: string;
}) {
  const style = useMemo(() => [styles.exampleText, { color: textColor, marginBottom: 6 }], [textColor]);
  return (
    <View testID="grammar-exercise-words-group">
      <GlossText text={text} glosses={glosses} learnedLang={learnedLang} style={style} />
    </View>
  );
});

const NO_WORDS: readonly ExerciseWord[] = [];

function ExerciseWordsSection({
  count,
  getWords,
  label,
  accentText,
  textColor,
  g,
  learnedLang,
  contentLang,
  knownIds,
  overrides,
}: {
  count: number;
  getWords: () => readonly ExerciseWord[];
  label: string;
  accentText: string;
  textColor: string;
  g: ReturnType<typeof useGrammarColors>;
  learnedLang: Parameters<typeof buildGlossMap>[1]['learnedLang'];
  contentLang: string;
  knownIds: Parameters<typeof buildGlossMap>[1]['knownWordIds'];
  overrides: Parameters<typeof buildGlossMap>[1]['overrides'];
}) {
  const lessonGloss = useLessonGloss();
  const [open, setOpen] = useState(false);
  const [shown, setShown] = useState(1);
  // Only while open: articulos-genero lists 4K words, and the section starts closed (the list is cached).
  const words = open ? getWords() : NO_WORDS;
  const text = useMemo(() => (open ? words.map((w) => w.display).join(', ') : ''), [open, words]);
  const groups = useMemo(() => {
    if (!open) return [];
    const out: string[][] = [];
    let prev = '';
    for (const { display: w } of words) {
      const key = w.normalize('NFD').replace(/\p{M}/gu, '').charAt(0).toLowerCase();
      if (out.length === 0 || key !== prev) out.push([]);
      out[out.length - 1].push(w);
      prev = key;
    }
    return out.map((grp) => grp.join(', '));
  }, [open, words]);
  const glosses = useMemo(
    () =>
      open
        ? lessonGloss
          ? lessonGloss.mapFor(text)
          : buildGlossMap(text, { learnedLang, nativeLang: contentLang, knownWordIds: knownIds, overrides })
        : undefined,
    [open, text, learnedLang, contentLang, knownIds, overrides, lessonGloss],
  );
  useEffect(() => {
    if (!open || shown >= groups.length) return;
    const id = setTimeout(() => setShown((n) => n + 1), 0);
    return () => clearTimeout(id);
  }, [open, shown, groups.length]);
  return (
    <>
      <Pressable testID="grammar-exercise-words-toggle" accessibilityRole="button" onPress={() => {
          setShown(1);
          setOpen((o) => !o);
        }} hitSlop={10}>
        <Text style={[styles.sectionLabel, { color: accentText }, softCaseStyle(g)]}>
          {`${label} (${count})`} {open ? '▾' : '▸'}
        </Text>
      </Pressable>
      {open && glosses ? (
        <Card classicStyle={styles.card}>
          <View testID="grammar-exercise-words">
            {groups.slice(0, shown).map((grp) => (
              <ExerciseWordGroup key={grp} text={grp} glosses={glosses} learnedLang={learnedLang} textColor={textColor} />
            ))}
          </View>
        </Card>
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
    drillItemId,
    setDrillItemId,
    dock,
    scrollRef,
    speaking,
    transformSeen,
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
  const lessonGloss = useLessonGloss();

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
  const knownIds = cumulativeCorpusWordIds(lesson.level, learnedLang);
  // the lesson's own glossary wins over the shared per-language form glosses
  const overrides = {
    ...formGlosses(learnedLang),
    ...Object.fromEntries((lesson.glossary ?? []).map((g) => [normalizeWordToken(g.word), g.gloss])),
  };
  // a button only for the kinds that have items in the lesson
  // (e.g. hay-estar gets no conjugation button, since it has no form item).
  const kindCounts = grammarKindCounts(lesson);
  const availableKinds = KIND_ORDER.filter((k) => kindCounts[k] > 0);
  // the deck button only where the lesson actually
  // has a conjugation table (lib/grammar/tableDeck.ts already excludes the
  // reference GridTables and vosotros rows).
  const tableDeckCells = askedTableCellsForLesson(lesson, learnedLang);
  // a table-less lesson gets a word-deck
  // instead, built from its own vocabulary; only shown at >= 8 cards, and
  // never alongside the table-deck button (no two buttons).
  // In es→en it is built from the English vocabulary; with too few words there is no button.
  const wordDeckCells = tableDeckCells.length === 0 ? wordCellsForLesson(lesson, learnedLang) : [];
  // the end-of-lesson test's own row, not part of the lesson %.
  const lessonTestResult = lessonTestFromRows(progressRows, String(topicId));
  const testReady = lessonTestUnlocked(lesson, progressRows, String(topicId));
  const startTest = () => setPhase('test');

  // Two worked examples from the first items, so the lesson SHOWS the rule
  // before it asks anything.
  // A mark task's sentence is already complete, with nothing to fill in, so the
  // worked examples come from the gap items.
  // Because of the union lesson shape, the `.filter` narrowing only works
  // correctly when built on a flat `GrammarItem[]` cast, as with rule/more.
  // LessonV2's items array also holds match/form items,
  // which have no `sentence`/`options` fields, so here we must narrow
  // explicitly to (kind missing or 'gap') items, not just exclude mark.
  const worked = (lesson.items as GrammarItem[])
    .filter((item): item is GrammarGapItem => item.kind === undefined || item.kind === 'gap')
    .slice(0, 3)
    .map((item) => ({
      filled: item.sentence.replace('___', item.options[item.correct]),
      why: item.why[contentLang] ?? item.why.en,
    }));
  const shownTexts = worked.map((w) => w.filled);
  const exerciseWordTotal = exerciseWordCount(lesson, learnedLang, shownTexts);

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
      <Text style={[styles.levelTag, { color: colors.tint }]}>{lesson.level}</Text>
      <View style={styles.cornerClear} />
    </View>
  );
  // the title color on the brutalist palette is ink (the filled a / b colors are unreadable as text on paper).
  const accentText = accentColor(g, colors.tint);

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
        <Text style={[styles.btnText, filled ? { color: colors.onTint } : { color: colors.tint }]}>{label}</Text>
      </Pressable>
    );

  if (phase === 'test') {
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

  if (phase === 'drill') {
    return (
      <View style={[styles.container, { backgroundColor: colors.background }]}>
        <DockSlotProvider host={dock}>
          {/* the drill's own round header (X, bar, XP chip, 💬) is the only header here, in every skin. */}
          {/* the lesson drill runs through the `drillKind` kind
              (the buttons start each kind separately); the Game tab's grammar-choice,
              lacking the `kinds` prop, still gets only its gap/mark round as before. */}
          <GrammarDrill
            topic={lesson}
            learnedLang={learnedLang}
            contentLang={contentLang}
            onFinish={finish}
            kinds={drillKinds}
            transformSeen={transformSeen}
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

  return (
    <View style={[styles.container, { backgroundColor: colors.background }]}>
      {header}
      <View testID="lesson-reading-xp">
        <XpChip />
      </View>
      <ScrollView
        ref={scrollRef}
        contentContainerStyle={[styles.body, themedDockPad(g)]}
        onScroll={(e) => setScrollY(String(topicId), e.nativeEvent.contentOffset.y)}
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
        <LessonBody blocks={lesson.body} contentLang={contentLang as ContentLang} learnedLang={learnedLang} />

        <Text style={[styles.sectionLabel, { color: accentText }, softCaseStyle(g)]}>{s.grammar.examplesLabel}</Text>
        {worked.map((w, i) => (
          <Card key={i} classicStyle={styles.card}>
            <View style={styles.exampleRow}>
              <GlossText
                text={w.filled}
                glosses={lessonGloss ? lessonGloss.mapFor(w.filled) : buildGlossMap(w.filled, { learnedLang, nativeLang: contentLang, knownWordIds: knownIds, overrides })}
                learnedLang={learnedLang}
                style={[styles.exampleText, { color: colors.text }]}
              />
              <SpeakButton onPress={() => speak(w.filled, speechLang(learnedLang))} iconStyle={styles.speak} hitSlop={10} />
            </View>
            <Text style={[styles.exampleWhy, { color: colors.tabIconDefault }]}>{w.why}</Text>
          </Card>
        ))}

        {exerciseWordTotal > 0 ? (
          <>
            <ExerciseWordsSection
              count={exerciseWordTotal}
              getWords={() => exerciseWords(lesson, learnedLang, shownTexts)}
              label={s.grammar.exerciseWordsLabel}
              accentText={accentText}
              textColor={colors.text}
              g={g}
              learnedLang={learnedLang}
              contentLang={contentLang}
              knownIds={knownIds}
              overrides={overrides}
            />
          </>
        ) : null}

        {/* one button per kind, so that sentences / matching / conjugation can be
            started separately, not the whole lesson at once.
            Under the button the kind's OWN %, with the same lessonPercent
            logic that gives the cumulative number on the Done screen. */}
        {lessonTestResult?.passed ? (
          <Text testID="grammar-test-passed" style={[styles.testPassedNote, { color: g.brutal ? g.ink : colors.success }]}>
            ✓ {s.lessonTest.passedBest(lessonTestResult.best)}
          </Text>
        ) : null}
        {lessonTestSize(lesson, learnedLang, contentLang) > 0 ? (
          <>
            {lessonButton('grammar-lesson-start-lessontest', s.lessonTest.take, startTest, testReady, true, !testReady)}
            <Text testID="grammar-lessontest-note" style={[styles.lessonTestNote, { color: g.brutal ? g.mu : colors.tabIconDefault }]}>
              {testReady ? s.lessonTest.rules(lessonTestSize(lesson, learnedLang, contentLang), LESSON_TEST_PASS_PCT) : s.lessonTest.finishFirst}
            </Text>
          </>
        ) : null}
        {availableKinds.map((kind, i) => {
          // for an abandoned round "3/10 · 30%" (an unanswered item counts 0), otherwise the
          // kind's best round; the better result overwrites the old one (lib/grammar/lessonScore.ts).
          const kindProg = kindProgressFromRows(progressRows, String(topicId), kind);
          const runInfo = kindProg.run ? runSummary(kindProg.run) : null;
          const kindPct = kindPercent(kindProg);
          return (
            <View key={kind}>
              {lessonButton(
                `grammar-start-${kind}`,
                kind === 'choice'
                    ? s.grammar.startChoice(kindCounts.choice)
                    : kind === 'article'
                      ? (learnedLang === 'de' ? s.grammar.startArticleDe : s.grammar.startArticle)(isArticleLesson(String(topicId)) ? Math.min(kindCounts.article, ARTICLE_ROUND_SIZE) : kindCounts.article)
                    : kind === 'match'
                      ? s.grammar.startMatch(kindCounts.match)
                      : kind === 'form'
                        ? s.grammar.startForm(kindCounts.form)
                        : kind === 'why'
                          ? s.grammar.startWhy(kindCounts.why)
                          : kind === 'spot'
                            ? s.grammar.startSpot(kindCounts.spot)
                            : kind === 'order'
                              ? s.grammar.startOrder(kindCounts.order)
                              : kind === 'dictation'
                                ? s.grammar.startDictation(kindCounts.dictation)
                                : kind === 'write'
                                  ? s.grammar.startWrite(kindCounts.write)
                                  : kind === 'noun'
                                    ? s.grammar.startNoun(kindCounts.noun)
                                    : kind === 'opencloze'
                                      ? s.grammar.startCloze(kindCounts.opencloze)
                                      : kind === 'fix'
                                        ? s.grammar.startFix(kindCounts.fix)
                                        : kind === 'bank'
                                          ? s.grammar.startBank(kindCounts.bank)
                                          : kindCounts.transform > TRANSFORM_ROUND_SIZE
                                    ? s.grammar.startTransformRound(TRANSFORM_ROUND_SIZE, kindCounts.transform)
                                    : s.grammar.startTransform(kindCounts.transform),
                () => {
                  setDrillKind(kind);
                  setPhase('drill');
                },
                true,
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

        {/* the deck button only where the lesson has
            a conjugation table; outlined, to read as an optional extra next
            to the per-kind drill buttons above. */}
        {tableDeckCells.length > 0 ? (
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
    </View>
  );
}
