import { useEffect, useMemo, useState } from 'react';
import { Pressable, ScrollView, View } from 'react-native';
import { NightSentence } from '@/components/grammar/drill/NightBlank';
import { Text } from '@/components/KText';

import Colors from '@/constants/Colors';
import { useTheme } from '@/lib/ThemeContext';
import { t } from '@/lib/i18n';
import { normalizeWordToken } from '@/data/words';
import { useLearner } from '@/lib/learner';
import {
  cumulativeCorpusWordIds,
  isFormItem,
  isArticleSetItem,
  isMarkItem,
  isMatchItem,
  isTransformItem,
  isWhyItem,
  type GrammarKind,
  type GrammarMarkItem,
  type GrammarTopicData,
} from '@/lib/games/content';
import { type ContentLang, type LessonBlock } from '@/lib/grammar/lessonTypes';
import { missOfItem, type GrammarMiss } from '@/lib/grammar/roundMiss';
import { markTokens } from '@/lib/games/grammarMark';
import { speak } from '@/lib/speech';
import { say } from '@/lib/say';
import { speechLang } from '@/lib/languages';
import { buildGrammarRound, grammarRoundItemKind, isChoiceRoundItem, wrongExplanation } from '@/lib/games/grammarChoice';
import { pickTransformRound, TRANSFORM_ROUND_SIZE } from '@/lib/grammar/transformRounds';
import { kindRoundSize, pickKindRound } from '@/lib/grammar/kindRounds';
import { spreadHard } from '@/lib/practice/difficulty';
import type { KindRun } from '@/lib/grammar/lessonScore';
import { useGrammarRoundProgress } from '@/lib/grammar/useGrammarRoundProgress';
import { buildGlossMap } from '@/lib/games/gloss';
import { hashString } from '@/lib/shuffle';
import { useCheckedEnd } from '@/lib/useCheckedEnd';
import GlossText from '@/components/games/GlossText';
import { GlossRuns, useLessonGloss } from '@/components/grammar/LessonGloss';
import RoundHeader from '@/components/RoundHeader';
import SpeakButton from '@/components/SpeakButton';
import WebSoundHint from '@/components/learn/WebSoundHint';
import OptionTile, { answerState } from '@/components/OptionTile';
import { BrutalBox, mutedColor, themedDockPad, softTitleStyle, softCaseStyle } from '@/components/grammar/Brutal';
import AnswerFeedbackBox from '@/components/grammar/AnswerFeedbackBox';
import { NewKindDrillItem } from '@/components/grammar/NewKinds';
import { useGrammarColors, type GrammarColors } from '@/lib/grammarColors';
import { MatchDrillItem, FormDrillItem } from '@/components/grammar/drill/MatchFormItems';
import { huPairMap, huPairTexts } from '@/lib/grammar/huPairs';
import { WhyDrillItem, TransformDrillItem } from '@/components/grammar/drill/WhyTransformItems';
import { BrutalInkButton, DockedNext, TenseBadge } from '@/components/grammar/drill/shared';
import { styles } from '@/components/grammar/GrammarDrill.styles';
import { noteTask } from '@/lib/stepDetail';

// The "which one is right, and why" drill, shared by the grammar course
// (app/grammar/[topic].tsx) and the Game tab's grammar-choice screen. It was
// only in the game before; the course needs exactly the same drill after its
// lesson, and a second copy would have drifted from this one within a month.
//
// the explanation appears after EVERY answer, right or wrong,
// with the rule, why the picked wrong option is wrong, and two more examples.
//
// The lesson drill walks through the kinds listed in the `kinds` prop and the
// lesson page starts each kind separately; without the prop, the Game tab's
// grammar-choice screen gets the old gap/mark-only (`choice`) round.

interface Props {
  topic: GrammarTopicData;
  learnedLang: string;
  contentLang: string;
  /** Fired once, when the last item has been answered and dismissed. */
  onFinish: (correct: number, total: number, roundItemIds?: string[]) => void;
  /** Extra rows under the explanation (e.g. the course's "back to the rule"). */
  footer?: React.ReactNode;
  /** which kinds go into the round; without it, only the choice kind (Game tab). */
  kinds?: readonly GrammarKind[];
  /** for the "transform" round's least-practiced-first ordering. */
  transformSeen?: Record<string, number>;
  kindSeen?: Record<string, number>; // how often each item was practised: a big pool is then played in parts (kindRounds.ts)
  /** for the feedback context: id of the item currently visible. */
  onItemChange?: (itemId: string) => void;
  onAnswer?: (itemId: string, correct: boolean) => void; // every answered item, for the XP (FB591)
  kindWeak?: Record<string, number>; // the items that went wrong lately: the hard ones, spread out in the round (kindRounds.ts)
  /** stats of the round at its end (BEFORE onFinish): time, the first mistaken sentence. */
  onRoundStats?: (stats: RoundStats) => void;
  /** the X closing the brutalist header (same as the lesson page's ← button: back to the lesson). */
  onClose?: () => void;
  /** the 💬 button of the round header: level, language pair and the card id (the screen knows the item). */
  feedback?: { level: string; languagePair: string; currentCard: string };
  /**
   * resumes an unfinished round: same seed and item list, from where it
   * stopped. If the item list no longer matches (the lesson changed), the
   * round restarts from the beginning.
   */
  resume?: Omit<KindRun, 'total'>;
  /** the round state after every answered item; the parent persists it. */
  onProgress?: (p: KindRun) => void;
}

// data for the end-of-round screen; in memory only, no DB write.
export interface RoundStats {
  seconds: number;
  /** Every mistaken answer of the round (task, what the learner gave, right solution), for the "Mistakes:" list. */
  misses: GrammarMiss[];
}

const CHOICE_ONLY: readonly GrammarKind[] = ['choice'];

// the round length in seconds (a separate function so Date.now is not called at render time).
const secondsSince = (startedAt: number) => Math.max(0, Math.round((Date.now() - startedAt) / 1000));

// The sentence translation of a choice (gap / mark) item sits behind the F button, just like
// for the transform item (transform-f). It is only drawn when the item has a `tr`
// (filled in by scripts/grammar-translate.py), otherwise there is no button.
function ChoiceTranslation({
  text,
  show,
  onToggle,
  g,
  colors,
  label,
}: {
  text: string;
  show: boolean;
  onToggle: () => void;
  g: GrammarColors;
  colors: (typeof Colors)['light'];
  label: string;
}) {
  return (
    <View style={styles.choiceTrRow}>
      {show ? (
        <Text testID="choice-translation" style={[styles.transformTranslation, styles.choiceTrText, { color: mutedColor(g, colors.tabIconDefault) }]}>
          {text}
        </Text>
      ) : (
        <View style={styles.choiceTrText} />
      )}
      {g.brutal ? (
        <BrutalBox testID="choice-f" accessibilityLabel={label} fill={show ? 'b' : 'paper'} offset={2} boxStyle={styles.brutalF} onPress={onToggle}>
          <Text style={[styles.fButtonText, { color: show ? g.onB : g.ink }]}>F</Text>
        </BrutalBox>
      ) : (
        <Pressable
          testID="choice-f"
          accessibilityLabel={label}
          onPress={onToggle}
          style={[styles.fButton, { borderColor: colors.tint, backgroundColor: show ? colors.tint : 'transparent' }]}
        >
          <Text style={[styles.fButtonText, { color: show ? colors.onTint : colors.tintText }]}>F</Text>
        </Pressable>
      )}
    </View>
  );
}

function findFormTable(topic: GrammarTopicData, tableId: string): Extract<LessonBlock, { kind: 'table' }> | undefined {
  return topic.body.find((b): b is Extract<LessonBlock, { kind: 'table' }> => b.kind === 'table' && b.id === tableId);
}

export default function GrammarDrill({ topic, learnedLang, contentLang, onFinish, footer, kinds = CHOICE_ONLY, transformSeen, kindSeen, kindWeak, onItemChange, onAnswer, onRoundStats, onClose, feedback, resume, onProgress }: Props) {
  const { theme } = useTheme();
  const colors = Colors[theme];
  const g = useGrammarColors();
  const s = t();

  const [seed] = useState(() => resume?.seed ?? hashString(`${topic.topic}:${Date.now()}`));
  const fullRound = useMemo(() => buildGrammarRound(topic, seed), [topic, seed]);
  const transformPool = useMemo(() => fullRound.map((r) => r.item).filter(isTransformItem), [fullRound]);
  // round-based batching (least-practiced first, at most 10 items)
  // only applies when a pure "sentence transformation only" start
  // REALLY has more items than one round; on a smaller lesson (where one round covers
  // every item anyway) the old authored-order, seedless behaviour
  // stays, so the other kinds and the small lessons' deterministic
  // order are not upset for no reason.
  const useTransformRounds = kinds.length === 1 && kinds[0] === 'transform' && transformPool.length > TRANSFORM_ROUND_SIZE;
  const round = useMemo(() => {
    if (useTransformRounds) {
      const picked = pickTransformRound(transformPool, transformSeen ?? {}, TRANSFORM_ROUND_SIZE, seed);
      return spreadHard(picked, (item) => (kindWeak?.[item.id] ?? 0) > 0).map((item) => ({ item }));
    }
    const pool = fullRound.filter((r) => kinds.includes(grammarRoundItemKind(r)));
    return kindSeen && kinds.length === 1 ? pickKindRound(pool, kindSeen, kindRoundSize(kinds[0], pool.length, learnedLang), seed, kinds[0] === 'write' ? undefined : kindWeak) : pool; // the writing tasks keep their written order
  }, [useTransformRounds, transformPool, transformSeen, kindSeen, kindWeak, learnedLang, seed, fullRound, kinds]);
  // id list of the round's items (for saving an unfinished round and for validating
  // the resume) and the round's units: one item is 1 unit, matching is as many as it has
  // pairs (the partial credit is the ratio of right pairs, so the round total is in pairs too).
  const roundIds = useMemo(() => round.map((r) => r.item.id), [round]);
  const totalUnits = useMemo(() => round.reduce((n, r) => n + (isMatchItem(r.item) ? r.item.pairs.length : 1), 0), [round]);
  const { initialIndex, initialCorrect, recordChoice, saveProgress, misses: missesRef } = useGrammarRoundProgress({ seed, ids: roundIds, total: totalUnits, resume, onProgress });
  const [index, setIndex] = useState(initialIndex);
  const [selected, setSelected] = useState<number | null>(null);
  const [correctCount, setCorrectCount] = useState(initialCorrect);
  // whether the choice item's sentence translation (F button) is open; closed again for a new item.
  const [showTr, setShowTr] = useState(false);
  const [startedAt] = useState(() => Date.now());
  const noteResult = (wasCorrect: boolean, miss?: GrammarMiss | null) => {
    onAnswer?.(round[index].item.id, wasCorrect);
    const shown = round[index];
    noteTask(topic.topic, shown.item.id, wasCorrect, { lang: learnedLang, question: miss?.prompt, given: miss?.given, correct: miss?.correct, options: isChoiceRoundItem(shown) ? shown.options : undefined });
    if (!wasCorrect && miss) missesRef.current.push(miss);
  };
  // the Settings accent-strictness switch, fetched once, only if the round needs it (transform, dictation, write, a form (German:
  // there it decides whether the digraph spelling counts for the umlaut and the ß; elsewhere whether a missing accent counts)).
  const { strictAccents, refresh } = useLearner();
  const hasTransform = kinds.some((k) => ['transform', 'dictation', 'write', 'opencloze', 'fix', 'bank', 'noun'].includes(k)) || kinds.includes('form');
  useEffect(() => {
    if (!hasTransform) return;
    refresh(['strictAccents']).catch(() => {
      // a failed read leaves the accent setting at its default (off)
    });
  }, [hasTransform, refresh]);

  // from this the parent knows which item the learner complained about (feedback context).
  useEffect(() => {
    const id = round[index]?.item.id;
    if (id) onItemChange?.(id);
  }, [round, index, onItemChange]);

  const checkedEnd = useCheckedEnd();
  const lessonGloss = useLessonGloss();
  const roundItem = round[index];
  if (!roundItem) return null;

  const advance = (finalCorrectCount: number) => {
    if (index + 1 < round.length) {
      saveProgress(index + 1, finalCorrectCount);
      setIndex((i) => i + 1);
      setSelected(null);
      setShowTr(false);
      return;
    }
    // the round's item ids are only needed for round-based batching (the
    // parent computes the `seen` map from them); the other branches get the earlier
    // 2-argument call, so the existing onFinish tests
    // (toHaveBeenCalledWith(correct, total)) don't break.
    onRoundStats?.({ seconds: secondsSince(startedAt), misses: missesRef.current });
    if (useTransformRounds || kindSeen) onFinish(finalCorrectCount, totalUnits, round.map((r) => r.item.id));
    else onFinish(finalCorrectCount, totalUnits);
  };

  // The gap/mark answer that got us here was scored on selection (below), so
  // correctCount is already final by the time this render exists.
  const next = () => advance(correctCount);

  // Match/form score at COMPLETION time, in the same event as the "next" tap,
  // so correctCount's state update has not landed yet; the final tally is
  // computed locally instead of trusted from the (possibly stale) closure.
  // `correctUnits` is the partial credit (matching's right pairs); without it the item is 1 unit, right or not.
  // given is what the learner answered (typed text, the picked option, the built sentence), for the Mistakes list.
  const completeItem = (wasCorrect: boolean, correctUnits?: number, given?: string) => {
    // a Hungarian speaker's match mistakes are listed with the Hungarian meanings, as the task showed them
    const huTexts = contentLang === 'hu' && isMatchItem(roundItem.item) ? huPairTexts(roundItem.item, huPairMap(learnedLang, topic.topic)) : null;
    noteResult(wasCorrect, wasCorrect ? null : missOfItem(roundItem.item, contentLang, given, huTexts));
    const finalCount = correctCount + (correctUnits ?? (wasCorrect ? 1 : 0));
    if (finalCount !== correctCount) setCorrectCount(finalCount);
    advance(finalCount);
  };

  // neo-brutalist header: segmented progress.
  const progressText = s.games.grammarChoice.progress(index + 1, round.length);
  const roundHeader = (
    <RoundHeader
      onExit={onClose}
      exitTestID="grammar-back"
      progress={{ done: index, total: round.length }}
      progressTestID="grammar-drill-segments"
      {...feedback}
    />
  );
  const header = g.brutal ? (
    <View style={styles.brutalHead}>
      {roundHeader}
      <Text testID="grammar-drill-progress" style={[styles.brutalProgress, { color: g.mu }, softTitleStyle(g)]}>
        {progressText}
      </Text>
    </View>
  ) : (
    <>
      {roundHeader}
      <Text testID="grammar-drill-progress" style={[styles.progress, { color: colors.tabIconDefault }]}>
        {progressText}
      </Text>
    </>
  );

  if (!isChoiceRoundItem(roundItem)) {
    return (
      <ScrollView {...checkedEnd.scroll} testID="grammar-drill-scroll" style={{ backgroundColor: colors.background }} contentContainerStyle={[styles.body, themedDockPad(g)]} keyboardShouldPersistTaps="handled">
        {header}
        {isMatchItem(roundItem.item) ? (
          <MatchDrillItem key={roundItem.item.id} item={roundItem.item} lesson={topic} contentLang={contentLang} learnedLang={learnedLang} huText={contentLang === 'hu' ? huPairMap(learnedLang, topic.topic) : null} colors={colors} s={s} onDone={completeItem} />
        ) : isFormItem(roundItem.item) ? (
          <FormDrillItem
            key={roundItem.item.id}
            item={roundItem.item}
            table={findFormTable(topic, roundItem.item.table)}
            contentLang={contentLang as ContentLang}
            learnedLang={learnedLang}
            strictAccents={strictAccents}
            colors={colors}
            s={s}
            onDone={(ok, given) => completeItem(ok, undefined, given)}
          />
        ) : isWhyItem(roundItem.item) ? (
          <WhyDrillItem
            key={roundItem.item.id}
            item={roundItem.item}
            learnedLang={learnedLang}
            contentLang={contentLang as ContentLang}
            colors={colors}
            s={s}
            onDone={(ok, given) => completeItem(ok, undefined, given)}
          />
        ) : isTransformItem(roundItem.item) ? (
          <TransformDrillItem
            key={roundItem.item.id}
            item={roundItem.item}
            learnedLang={learnedLang}
            contentLang={contentLang as ContentLang}
            strictAccents={strictAccents}
            colors={colors}
            s={s}
            onDone={(ok, given) => completeItem(ok, undefined, given)}
          />
        ) : (
          <NewKindDrillItem
            key={roundItem.item.id}
            item={roundItem.item}
            learnedLang={learnedLang}
            contentLang={contentLang as ContentLang}
            strictAccents={strictAccents}
            lessonItems={topic.items}
            lessonBody={topic.body}
            lessonTopic={topic.topic}
            onChecked={checkedEnd.mark}
            onDone={(ok, _mistyped, given) => completeItem(ok, undefined, given)}
          />
        )}
      </ScrollView>
    );
  }

  const current = roundItem;
  const answered = selected !== null;
  const isCorrect = answered && selected === current.correctIndex;
  const pickedText = answered ? current.options[selected] : undefined;
  // in the mark task the sentence stays whole, there is nothing to split in two. The
  // index of the tappable words points into `current.options` (the round builder puts
  // the sentence's words there), spaces and punctuation are left out of it.
  const marking = isMarkItem(current.item);
  const [before, after] = marking ? ['', ''] : current.item.sentence.split('___');
  const markParts = marking ? markTokens(current.item.sentence) : [];
  const wordIndexByToken: number[] = [];
  let wordCursor = 0;
  for (const part of markParts) wordIndexByToken.push(part.isWord ? wordCursor++ : -1);

  const knownIds = cumulativeCorpusWordIds(topic.level, learnedLang);
  const overrides = Object.fromEntries((topic.glossary ?? []).map((g) => [normalizeWordToken(g.word), g.gloss]));

  const selectOption = (optIdx: number) => {
    if (answered) return;
    setSelected(optIdx);
    // the translation (tr: for the el / la item the noun's meaning and the sentence's translation) opens by itself after the
    // answer, FB698; the F button still toggles.
    if (current.item.tr || isArticleSetItem(current.item)) setShowTr(true);
    if (recordChoice(current.item.id, optIdx === current.correctIndex, index, correctCount)) setCorrectCount((c) => c + 1);
    // the correct, filled-in sentence is spoken, after right and wrong answers alike.
    speak(
      marking ? current.item.sentence : current.item.sentence.replace('___', current.options[current.correctIndex]),
      speechLang(learnedLang)
    );
    noteResult(optIdx === current.correctIndex, {
      prompt: current.item.sentence,
      given: current.options[optIdx],
      correct: marking ? current.options[current.correctIndex] : current.item.sentence.replace('___', current.options[current.correctIndex]),
    });
  };

  // replay of the sentence the automatic play speaks (gap item, correct option filled in); only after the answer,
  // before it the spoken sentence would give the answer away.
  const spoken = answered && !marking ? current.item.sentence.replace('___', current.options[current.correctIndex]) : undefined;
  const replay = spoken !== undefined ? () => say(spoken, learnedLang) : undefined;
  // "No sound?" (feedback row 923): when the browser cannot speak it, the reason stands by the speaker
  const soundHint = spoken !== undefined && <WebSoundHint texts={{ [learnedLang]: spoken }} color={colors.warning} ground={g.brutal ? g.bg : undefined} />;

  // the badge only shows on the gap branch (choice); the mark item
  // has no `tense` field (lessonTypes.ts).
  const badgeTense = !marking && !isMarkItem(current.item) ? current.item.tense : undefined;
  // the sentence's translation in the UI language (if the item has a `tr`).
  const choiceTr = current.item.tr ? (current.item.tr[contentLang as ContentLang] ?? current.item.tr.en) : undefined;

  // Neo-brutalist: the sentence in a box, the gap a b-filled block,
  // the answers in a 2x2 grid, the right one = fill + tick,
  // the feedback box b-filled.
  if (g.brutal) {
    const blankFill = answered ? (isCorrect ? g.a : g.ink) : g.b;
    const blankColor = answered ? (isCorrect ? g.onA : g.bg) : g.onB;
    return (
      <ScrollView testID="grammar-drill-scroll" style={{ backgroundColor: colors.background }} contentContainerStyle={[styles.body, themedDockPad(g)]} keyboardShouldPersistTaps="handled">
        {header}
        {badgeTense ? <TenseBadge tense={badgeTense} colors={colors} /> : null}

        {marking ? (
          <Text style={[styles.markPrompt, { color: g.ink, textTransform: 'uppercase' }, softCaseStyle(g)]}>
            {s.games.grammarChoice.markPrompt(
              s.games.grammarChoice.wordClass[(current.item as GrammarMarkItem).target] ??
                (current.item as GrammarMarkItem).target
            )}
          </Text>
        ) : null}
        <BrutalBox boxStyle={styles.brutalSentenceBox}>
          {marking ? (
            <Text style={[styles.sentence, { color: g.ink }]}>
              {markParts.map((tok, i) => {
                if (!tok.isWord) return <Text key={`s${i}`}>{tok.text}</Text>;
                const wordIndex = wordIndexByToken[i];
                const isRightAnswer = wordIndex === current.correctIndex;
                const isPicked = selected === wordIndex;
                const hit = answered && isRightAnswer;
                const miss = answered && isPicked && !isRightAnswer;
                return (
                  <Text
                    key={`w${i}`}
                    testID="grammar-mark-word"
                    onPress={() => selectOption(wordIndex)}
                    style={{
                      color: hit ? g.onFill : miss ? g.bg : g.ink,
                      backgroundColor: hit ? g.a : miss ? g.ink : undefined,
                      fontWeight: '500',
                      textDecorationLine: answered ? 'none' : 'underline',
                    }}
                  >
                    {tok.text}
                  </Text>
                );
              })}
            </Text>
          ) : g.soft ? (
            <NightSentence g={g} before={before} after={after} answered={answered} isCorrect={isCorrect} text={pickedText} />
          ) : (
            <Text style={[styles.sentence, { color: g.ink }]}>
              <GlossRuns text={before} />
              <Text style={{ backgroundColor: blankFill, color: blankColor, fontWeight: '500' }}>
                {` ${answered ? pickedText : '____'} `}
              </Text>
              <GlossRuns text={after} />
            </Text>
          )}
        </BrutalBox>
        {choiceTr ? (
          <ChoiceTranslation text={choiceTr} show={showTr} onToggle={() => setShowTr((v) => !v)} g={g} colors={colors} label={s.grammar.showTranslation} />
        ) : null}

        <View style={marking ? styles.hiddenOptions : styles.brutalOptions}>
          {(marking ? [] : current.options).map((opt, i) => {
            const isPicked = selected === i;
            const isRightAnswer = i === current.correctIndex;
            return (
              <OptionTile
                key={opt}
                testID="grammar-option"
                label={opt}
                state={answerState(answered, isRightAnswer, isPicked)}
                onPress={() => selectOption(i)}
                disabled={answered}
                style={styles.brutalOption}
              />
            );
          })}
        </View>

        {answered ? (
          <>
          <AnswerFeedbackBox correct={isCorrect} badgeLabel={isCorrect ? s.grammar.perfect : s.games.wrongFeedback} style={styles.brutalFeedback}>
            <Text style={[styles.explainText, { color: g.ink }]}>{current.item.why[contentLang] ?? current.item.why.en}</Text>
            {!isCorrect && pickedText !== undefined ? (
              <Text style={[styles.explainText, { color: g.ink }]}>
                {wrongExplanation(current.item, pickedText, contentLang) ??
                  (marking ? s.games.grammarChoice.markWrong : '')}
              </Text>
            ) : null}
            {(current.item.examples ?? []).map((ex, i) => (
              <GlossText
                key={i}
                text={ex}
                glosses={lessonGloss ? lessonGloss.mapFor(ex) : buildGlossMap(ex, { learnedLang, nativeLang: contentLang, knownWordIds: knownIds, overrides })}
                learnedLang={learnedLang}
                style={[styles.example, { color: g.ink }]}
              />
            ))}
          </AnswerFeedbackBox>
          {replay ? <SpeakButton testID="choice-speak" onPress={replay} brutalStyle={styles.formSpeakBrutal} /> : null}
          {soundHint}
          </>
        ) : null}
        {answered ? (
          <DockedNext onPress={next} spacer inline={<BrutalInkButton g={g} testID="grammar-next" label={s.grammar.nextArrow} onPress={next} />} />
        ) : null}
        {answered ? footer : null}
      </ScrollView>
    );
  }

  return (
    <ScrollView testID="grammar-drill-scroll" style={{ backgroundColor: colors.background }} contentContainerStyle={[styles.body, themedDockPad(g)]} keyboardShouldPersistTaps="handled">
      {header}
      {badgeTense ? <TenseBadge tense={badgeTense} colors={colors} /> : null}

      {marking ? (
        <>
          <Text style={[styles.markPrompt, { color: colors.text }]}>
            {s.games.grammarChoice.markPrompt(
              s.games.grammarChoice.wordClass[(current.item as GrammarMarkItem).target] ??
                (current.item as GrammarMarkItem).target
            )}
          </Text>
          <View style={[styles.sentenceCard, { backgroundColor: colors.card }]}>
            <Text style={[styles.sentence, { color: colors.text }]}>
              {markParts.map((tok, i) => {
                if (!tok.isWord) return <Text key={`s${i}`}>{tok.text}</Text>;
                const wordIndex = wordIndexByToken[i];
                const isRightAnswer = wordIndex === current.correctIndex;
                const isPicked = selected === wordIndex;
                const color = answered && isRightAnswer ? colors.successText : answered && isPicked ? colors.dangerText : colors.tintText;
                return (
                  <Text
                    key={`w${i}`}
                    testID="grammar-mark-word"
                    onPress={() => selectOption(wordIndex)}
                    style={{ color, fontWeight: answered && (isRightAnswer || isPicked) ? '700' : '400' }}
                  >
                    {tok.text}
                  </Text>
                );
              })}
            </Text>
          </View>
        </>
      ) : (
        <View style={[styles.sentenceCard, { backgroundColor: colors.card }]}>
          <Text style={[styles.sentence, { color: colors.text }]}>
            <GlossRuns text={before} />
            <Text style={{ color: answered ? (isCorrect ? colors.successText : colors.dangerText) : colors.tintText, fontWeight: '700' }}>
              {answered ? pickedText : '____'}
            </Text>
            <GlossRuns text={after} />
          </Text>
        </View>
      )}
      {choiceTr ? (
        <ChoiceTranslation text={choiceTr} show={showTr} onToggle={() => setShowTr((v) => !v)} g={g} colors={colors} label={s.grammar.showTranslation} />
      ) : null}

      <View style={marking ? styles.hiddenOptions : styles.options}>
        {(marking ? [] : current.options).map((opt, i) => {
          const isPicked = selected === i;
          const isRightAnswer = i === current.correctIndex;
          return (
            <OptionTile
              key={opt}
              testID="grammar-option"
              label={opt}
              state={answerState(answered, isRightAnswer, isPicked)}
              onPress={() => selectOption(i)}
              disabled={answered}
            />
          );
        })}
      </View>

      {answered ? (
        <AnswerFeedbackBox correct={isCorrect} badgeLabel={isCorrect ? s.games.correctFeedback : s.games.wrongFeedback} style={styles.explainCard}>
          <Text style={[styles.explainText, { color: colors.text }]}>{current.item.why[contentLang] ?? current.item.why.en}</Text>
          {!isCorrect && pickedText !== undefined ? (
            <Text style={[styles.explainText, { color: colors.tabIconDefault }]}>
              {/* any word in the sentence can be tapped, so the mark
                  task has a generic fallback explanation. */}
              {wrongExplanation(current.item, pickedText, contentLang) ??
                (marking ? s.games.grammarChoice.markWrong : '')}
            </Text>
          ) : null}
          {(current.item.examples ?? []).map((ex, i) => (
            <GlossText
              key={i}
              text={ex}
              glosses={lessonGloss ? lessonGloss.mapFor(ex) : buildGlossMap(ex, { learnedLang, nativeLang: contentLang, knownWordIds: knownIds, overrides })}
              learnedLang={learnedLang}
              style={[styles.example, { color: colors.text }]}
            />
          ))}
          {replay ? <SpeakButton testID="choice-speak" onPress={replay} style={styles.formSpeak} iconStyle={styles.formSpeakIcon} /> : null}
          {soundHint}
          {footer}
        </AnswerFeedbackBox>
      ) : null}
      {answered ? (
        <DockedNext
          onPress={next}
          spacer
          inline={
            <Pressable testID="grammar-next" style={[styles.btn, { backgroundColor: colors.tint, marginTop: 12 }]} onPress={next}>
              <Text style={[styles.btnText, { color: colors.onTint }]}>{s.games.understood}</Text>
            </Pressable>
          }
        />
      ) : null}
    </ScrollView>
  );
}
