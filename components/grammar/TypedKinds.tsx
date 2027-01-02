import { Fragment, useMemo, useRef, useState, type ReactNode } from 'react';
import { Keyboard, Platform, StyleSheet, TextInput, View, type DimensionValue, type TextStyle } from 'react-native';
import { Text } from '@/components/KText';

import AnswerCompare from '@/components/grammar/AnswerCompare';
import AnswerFeedbackBox from '@/components/grammar/AnswerFeedbackBox';
import ClozeFix from '@/components/grammar/ClozeFix';
import { BrutalBox, inkButtonText, softCaseStyle } from '@/components/grammar/Brutal';
import MistypedButton, { mistypedDock } from '@/components/grammar/MistypedButton';
import Colors from '@/constants/Colors';
import { ON_FILL } from '@/constants/GrammarPalettes';
import { tapTarget } from '@/constants/Theme';
import { useDockedAction } from '@/components/learn/DockSlot';
import { useGrammarColors, type GrammarColors } from '@/lib/grammarColors';
import { useTheme } from '@/lib/ThemeContext';
import { charDiff } from '@/lib/charDiff';
import { t } from '@/lib/i18n';
import { useFocusOnNewCard } from '@/lib/learn/useFocusOnNewCard';
import AnswerInput from '@/components/learn/AnswerInput';
import { speechLang } from '@/lib/languages';
import { fixedSentence } from '@/lib/grammar/fixedSentence';
import type { BankItem, ClozeItem, ContentLang, FixItem, LessonBlock, NounItem } from '@/lib/grammar/lessonTypes';
import { rejectedAnswerLog } from '@/lib/rejectedAnswerLog';
import { clozeParts, filledCloze, filledSentence, gradeCloze, isBankAnswerRight, isFixAnswerRight, isNounAnswerRight } from '@/lib/grammar/typedKinds';
import { takesSetWords } from '@/lib/grammar/setWords';
import { hashString, shuffleArray } from '@/lib/shuffle';
import { speak } from '@/lib/speech';
import { useStopSpeechOnLeave } from '@/lib/say';
import { GlossRuns } from '@/components/grammar/LessonGloss';

type Lang = ContentLang;

function ItemHead({ title }: { title: string }) {
  const g = useGrammarColors();
  return (
    <View style={styles.head}>
      <Text style={[styles.headText, { color: g.mu }, softCaseStyle(g)]}>{title}</Text>
    </View>
  );
}

// The typed task kinds of the grammar tests, in their own file (NewKinds.tsx hands the round items over, see NewKindDrillItem).
// Open cloze, error correction by typing, word bank and the typed noun form. All four are 1 unit in scoring (right
// or not), the typing rules are those of the sentence writing, the right sentence is spoken after the answer.

/** Night only (FB719/720): the result content with its own rows (your answer / correct answer), inside the shared AnswerFeedbackBox. */
function NightResult({ prefix, g, correct, typedRight, typed, answer, filled, why, whyId, extra }: {
  prefix: string;
  g: GrammarColors;
  correct: boolean;
  typedRight: boolean;
  typed: string;
  answer: string;
  filled: string;
  why: string;
  whyId: string;
  extra?: string;
}) {
  const s = t();
  const colors = Colors[useTheme().theme];
  const ok = colors.successText;
  const bad = colors.dangerText;
  const at = correct ? filled.indexOf(answer) : -1;
  const rightChars = charDiff(answer, typed, { case: true, accents: false }).filter((d) => !d.missing);
  return (
    <AnswerFeedbackBox correct={correct} testID={`${prefix}-${correct ? 'correct' : 'wrong'}`} badgeLabel={correct ? s.grammar.correct : s.games.wrongFeedback.replace(/[!.]$/, '')} style={styles.nightCard}>
      {typedRight ? (
        <Text testID={`${prefix}-sentence`} style={[styles.writeSentence, { color: g.ink }]}>
          {at >= 0 ? (
            <>
              <GlossRuns text={filled.slice(0, at)} />
              <Text style={{ color: ok }}><GlossRuns keepColor text={answer} /></Text>
              <GlossRuns text={filled.slice(at + answer.length)} />
            </>
          ) : (
            <GlossRuns text={filled} />
          )}
        </Text>
      ) : (
        <>
          <View style={styles.nightRow}>
            <Text style={[styles.nightLabel, { color: g.mu }]}>{s.grammar.yourAnswer}</Text>
            <Text testID="answer-compare-typed" style={[styles.nightBig, { color: bad, textDecorationLine: 'line-through' }]}>
              {typed}
            </Text>
          </View>
          <View style={styles.nightRow}>
            <Text style={[styles.nightLabel, { color: g.mu }]}>{s.grammar.correctAnswer}</Text>
            <Text testID="answer-compare-correct" style={[styles.nightBig, { color: ok }]}>
              {rightChars.map((d, i) => (
                <Text key={i} style={d.wrong ? { backgroundColor: colors.successFill, color: ON_FILL } : undefined}>
                  {d.ch}
                </Text>
              ))}
            </Text>
          </View>
        </>
      )}
      <Text testID={whyId} style={[styles.explain, { color: g.mu }]}>
        {why}
      </Text>
      {extra ? <Text style={[styles.translation, { color: g.mu }]}>{extra}</Text> : null}
    </AnswerFeedbackBox>
  );
}

/** One typed answer with its Check / Next bar and feedback box; the item's own head (what is asked) comes in as `head`. */
function TypedItem({
  prefix,
  itemId,
  head,
  enabled = true,
  forceWrong = false,
  isRight,
  answer,
  filled,
  why,
  whyId,
  extra,
  learnedLang,
  strictAccents,
  onDone,
  onShown,
  endOnMiss,
}: {
  prefix: string;
  itemId: string;
  head: ReactNode;
  /** The input appears only when true (the error-correction task shows it after the faulty word is found). */
  enabled?: boolean;
  /** The result is wrong whatever was typed (e.g. a wrong word was tapped on the way). */
  forceWrong?: boolean;
  isRight: (typed: string) => boolean;
  /** The right typed answer, for the comparison under a wrong one. */
  answer: string;
  /** The completed sentence or form, shown on the feedback and spoken. */
  filled: string;
  why: string;
  whyId: string;
  extra?: string;
  learnedLang: string;
  strictAccents: boolean;
  onDone: (correct: boolean, mistyped?: boolean, given?: string) => void;
  /** The answer is checked (its feedback is on screen), before Next. */
  onShown?: (correct: boolean) => void;
  /** A wrong answer ends the task at once (no feedback of its own): the caller shows the one page for the miss. */
  endOnMiss?: boolean;
}) {
  const g = useGrammarColors();
  const night = g.soft !== null;
  const s = t();
  const locale = speechLang(learnedLang);
  const [typed, setTyped] = useState('');
  const [result, setResult] = useState<{ correct: boolean; typedRight: boolean } | null>(null);
  const inputRef = useRef<TextInput>(null);
  useFocusOnNewCard(inputRef, enabled, itemId);
  useStopSpeechOnLeave();

  const check = () => {
    if (result || typed.trim() === '') return;
    Keyboard.dismiss(); // the feedback (right answer, why) must not sit behind the keyboard
    const typedRight = isRight(typed);
    if (!typedRight || forceWrong) rejectedAnswerLog.append({ at: Date.now(), where: typedRight ? `${prefix}+tap` : prefix, itemId, typed, expected: answer, lang: learnedLang, strictAccents });
    if (endOnMiss && !(typedRight && !forceWrong)) return onDone(false, undefined, typed);
    setResult({ correct: typedRight && !forceWrong, typedRight });
    onShown?.(typedRight && !forceWrong);
    speak(filled, locale);
  };

  const { docked, padBottom } = useDockedAction(
    !enabled
      ? null
      : result
        ? { label: s.grammar.nextArrow, tone: 'next', testID: 'grammar-next', onPress: () => onDone(result.correct, undefined, typed), secondary: mistypedDock(!result.typedRight, () => onDone(true, true)) }
        : { tone: 'check', testID: `${prefix}-check`, disabled: typed.trim() === '', onPress: check }
  );

  return (
    <View style={styles.body} testID={`${prefix}-item`}>
      {head}
      {enabled ? (
        <>
          <BrutalBox dashed={!!result && !result.correct} boxStyle={styles.inputBox}>
            <AnswerInput
              bare
              target={learnedLang}
              cardKey={`${prefix}-input`}
              inputRef={inputRef}
              testID={`${prefix}-input`}
              style={[styles.input, { color: g.ink }]}
              value={typed}
              onChangeText={setTyped}
              editable={!result}
              placeholder={s.card.typeIn(learnedLang)}
              placeholderTextColor={g.mu}
              onSubmitEditing={result ? undefined : check}
            />
          </BrutalBox>
          {result ? (
            <>
              {night ? (
                <NightResult prefix={prefix} g={g} correct={result.correct} typedRight={result.typedRight} typed={typed} answer={answer} filled={filled} why={why} whyId={whyId} extra={extra} />
              ) : (
              <>
              <AnswerFeedbackBox correct={result.correct} badgeLabel={result.correct ? s.grammar.correct : s.games.wrongFeedback} testID={`${prefix}-${result.correct ? 'correct' : 'wrong'}`} style={styles.feedback}>
                {result.typedRight ? (
                  <>
                    <Text testID={`${prefix}-sentence`} style={[styles.writeSentence, { color: g.ink }]}>
                      <GlossRuns text={filled} />
                    </Text>
                  </>
                ) : (
                  <AnswerCompare typed={typed} correct={answer} g={g} />
                )}
                {!result.typedRight && !docked ? <MistypedButton onPress={() => onDone(true, true)} /> : null}
                <Text testID={whyId} style={[styles.explain, { color: g.ink }]}>
                  {why}
                </Text>
                {extra ? <Text style={[styles.translation, { color: g.ink }]}>{extra}</Text> : null}
              </AnswerFeedbackBox>
              </>
              )}
              {night && !result.typedRight && !docked ? <MistypedButton onPress={() => onDone(true, true)} /> : null}
              {docked ? null : (
                <BrutalBox testID="grammar-next" fill="ink" boxStyle={styles.next} onPress={() => onDone(result.correct, undefined, typed)}>
                  <Text style={[styles.nextText, { color: inkButtonText(g) }, softCaseStyle(g)]}>{s.grammar.nextArrow}</Text>
                </BrutalBox>
              )}
            </>
          ) : docked ? null : (
            <BrutalBox testID={`${prefix}-check`} fill="ink" boxStyle={styles.next} onPress={check}>
              <Text style={[styles.nextText, { color: inkButtonText(g) }, softCaseStyle(g)]}>{s.grammar.check}</Text>
            </BrutalBox>
          )}
          {!strictAccents && !result ? (
            <Text testID={`${prefix}-accent-hint`} style={[styles.explain, { color: g.mu }]}>
              {s.grammar.accentHint}
            </Text>
          ) : null}
        </>
      ) : null}
      {docked ? <View style={{ height: padBottom }} /> : null}
    </View>
  );
}

type TypedProps<T> = {
  item: T;
  learnedLang: string;
  contentLang: Lang;
  strictAccents: boolean;
  onDone: (correct: boolean, mistyped?: boolean, given?: string) => void;
  onShown?: (correct: boolean) => void;
  endOnMiss?: boolean;
  /** The lesson's body: its verb tables tell the person of a form for a written-out subject ("yo como"). */
  lessonBody?: readonly LessonBlock[];
  /** The lesson's topic id (imperative and impersonal lessons take no written subject). */
  lessonTopic?: string;
};

// ---------------------------------------------------------------- open cloze
/** A browser's text field is 20 letters wide by itself, so every gap took a whole line of a phone: there it grows with the typed text. */
const webGapWidth = (typed: string): TextStyle | null =>
  Platform.OS === 'web' ? { width: `${Math.max(7, typed.length + 2)}ch` as DimensionValue, maxWidth: '100%' } : null;

export function ClozeDrillItem({ item, learnedLang, contentLang, strictAccents, onDone, onShown, endOnMiss, lessonBody, lessonTopic }: TypedProps<ClozeItem>) {
  const g = useGrammarColors();
  const s = t();
  const parts = useMemo(() => clozeParts(item.text), [item.text]);
  const [typed, setTyped] = useState<string[]>(() => item.answers.map(() => ''));
  const [result, setResult] = useState<boolean[] | null>(null);
  const firstRef = useRef<TextInput>(null);
  const inputs = useRef<(TextInput | null)[]>([]);
  useFocusOnNewCard(firstRef, true, item.id);
  useStopSpeechOnLeave();

  // the next empty gap after gap i (then from the start), or -1 when i is the only one left
  const nextEmpty = (i: number) => {
    const order = [...typed.keys()].filter((k) => k > i).concat([...typed.keys()].filter((k) => k < i));
    return order.find((k) => typed[k].trim() === '') ?? -1;
  };
  const submitGap = (i: number) => {
    if (result) return;
    const n = nextEmpty(i);
    if (n >= 0) inputs.current[n]?.focus();
    else check();
  };

  const allRight = result !== null && result.every(Boolean);
  const check = () => {
    if (result || typed.some((x) => x.trim() === '')) return;
    Keyboard.dismiss();
    const graded = gradeCloze(item, typed, strictAccents, { learnedLang, body: lessonBody, topic: lessonTopic });
    graded.forEach((ok, i) => {
      if (!ok) rejectedAnswerLog.append({ at: Date.now(), where: 'cloze', itemId: `${item.id}#${i}`, typed: typed[i], expected: [item.answers[i], ...(item.accept?.[i] ?? [])].join(' | '), lang: learnedLang, strictAccents });
    });
    if (endOnMiss && !graded.every(Boolean)) return onDone(false, undefined, filledCloze(item.text, typed));
    setResult(graded);
    onShown?.(graded.every(Boolean));
  };

  const { docked, padBottom } = useDockedAction(
    result
      ? { label: s.grammar.nextArrow, tone: 'next', testID: 'grammar-next', onPress: () => onDone(allRight, undefined, filledCloze(item.text, typed)), secondary: mistypedDock(!allRight, () => onDone(true, true)) }
      : { tone: 'check', testID: 'cloze-check', disabled: typed.some((x) => x.trim() === ''), onPress: check }
  );

  return (
    <View style={styles.body} testID="cloze-item">
      <ItemHead title={s.grammar.clozeHint} />
      <BrutalBox boxStyle={styles.sentenceBox}>
        <View testID="cloze-row" style={styles.clozeRow}>
          {parts.map((piece, i) => (
            <Fragment key={i}>
              {piece
                .split(/\s+/)
                .filter(Boolean)
                .map((w, j) => (
                  <Text key={j} style={[styles.clozeWord, { color: g.ink }]}>
                    {w}
                  </Text>
                ))}
              {i < parts.length - 1 ? (
                <BrutalBox dashed={!!result && !result[i]} boxStyle={styles.clozeBox}>
                  <AnswerInput
                    bare
                    target={learnedLang}
                    cardKey={`cloze-input-${i}`}
                    inputRef={(el) => {
                      inputs.current[i] = el;
                      if (i === 0) firstRef.current = el;
                    }}
                    testID={`cloze-input-${i}`}
                    style={[styles.clozeInput, webGapWidth(typed[i]), { color: g.ink }]}
                    value={typed[i]}
                    onChangeText={(v) => setTyped((prev) => prev.map((x, k) => (k === i ? v : x)))}
                    editable={!result}
                    returnKeyType={result || nextEmpty(i) < 0 ? 'done' : 'next'}
                    submitBehavior={result || nextEmpty(i) < 0 ? 'blurAndSubmit' : 'submit'}
                    onSubmitEditing={result ? undefined : () => submitGap(i)}
                  />
                </BrutalBox>
              ) : null}
            </Fragment>
          ))}
        </View>
      </BrutalBox>
      {result ? (
        <>
          <AnswerFeedbackBox correct={allRight} badgeLabel={allRight ? s.grammar.correct : s.games.wrongFeedback} testID={allRight ? 'cloze-correct' : 'cloze-wrong'} style={styles.feedback}>
            {!allRight && !docked ? <MistypedButton onPress={() => onDone(true, true)} /> : null}
            {allRight ? (
              <Text testID="cloze-sentence" style={[styles.writeSentence, { color: g.ink }]}>
                <GlossRuns text={filledCloze(item.text, item.answers)} />
              </Text>
            ) : takesSetWords(item) ? (
              <ClozeFix text={item.text} answers={item.answers} typed={typed} right={result} />
            ) : (
              <AnswerCompare typed={filledCloze(item.text, typed)} correct={filledCloze(item.text, item.answers)} g={g} />
            )}
            <Text testID="cloze-why" style={[styles.explain, { color: g.ink }]}>
              {item.why[contentLang] ?? item.why.en}
            </Text>
            <Text style={[styles.translation, { color: g.ink }]}>{item.tr[contentLang] ?? item.tr.en}</Text>
          </AnswerFeedbackBox>
          {docked ? null : (
            <BrutalBox testID="grammar-next" fill="ink" boxStyle={styles.next} onPress={() => onDone(allRight, undefined, filledCloze(item.text, typed))}>
              <Text style={[styles.nextText, { color: inkButtonText(g) }, softCaseStyle(g)]}>{s.grammar.nextArrow}</Text>
            </BrutalBox>
          )}
        </>
      ) : docked ? null : (
        <BrutalBox testID="cloze-check" fill="ink" boxStyle={styles.next} onPress={check}>
          <Text style={[styles.nextText, { color: inkButtonText(g) }, softCaseStyle(g)]}>{s.grammar.check}</Text>
        </BrutalBox>
      )}
      {!strictAccents && !result ? (
        <Text testID="cloze-accent-hint" style={[styles.explain, { color: g.mu }]}>
          {s.grammar.accentHint}
        </Text>
      ) : null}
      {docked ? <View style={{ height: padBottom }} /> : null}
    </View>
  );
}

// ---------------------------------------------------------------- error correction: find AND type the fix
export function FixDrillItem({ item, learnedLang, contentLang, strictAccents, onDone, onShown, endOnMiss, lessonBody, lessonTopic }:TypedProps<FixItem>) {
  const g = useGrammarColors();
  const s = t();
  const words = useMemo(() => item.es.split(/\s+/).filter(Boolean), [item.es]);
  const [wrongTaps, setWrongTaps] = useState<Set<number>>(new Set());
  const [found, setFound] = useState(false);
  // The right pick: the skin's neutral chip with a success BORDER (same source as AnswerFeedbackBox), never an accent fill.
  const { theme } = useTheme();
  const ok = g.extra?.success ?? Colors[theme].success;
  const foundBorder = { borderColor: ok, borderTopColor: ok, borderRightColor: ok, borderBottomColor: ok, borderLeftColor: ok, borderStyle: 'solid' } as const;
  const tapWord = (i: number) => {
    if (found) return;
    if (i === item.wrongIndex) setFound(true);
    else setWrongTaps((prev) => new Set(prev).add(i));
  };
  const head = (
    <>
      <ItemHead title={found ? s.grammar.fixTypeHint : s.grammar.spotPrompt} />
      <BrutalBox boxStyle={styles.sentenceBox}>
        <View style={styles.wordRow}>
          {words.map((w, i) => {
            const isWrong = i === item.wrongIndex;
            const missed = wrongTaps.has(i);
            return (
              <BrutalBox
                key={i}
                testID={`fix-word-${i}`}
                fill="paper"
                dashed={missed}
                offset={2}
                style={missed ? styles.dim : undefined}
                boxStyle={found && isWrong ? [styles.chip, foundBorder] : styles.chip}
                onPress={() => tapWord(i)}
                disabled={found}
              >
                <Text style={[styles.chipText, { color: g.ink }]}>{w}</Text>
              </BrutalBox>
            );
          })}
        </View>
      </BrutalBox>
      {!found && wrongTaps.size > 0 ? <Text style={[styles.note, { color: g.mu }]}>{s.grammar.spotWordFine}</Text> : null}
    </>
  );
  return (
    <TypedItem
      prefix="fix"
      itemId={item.id}
      head={head}
      enabled={found}
      forceWrong={wrongTaps.size > 0}
      isRight={(typed) => isFixAnswerRight(typed, item, strictAccents, { learnedLang, body: lessonBody, topic: lessonTopic })}
      answer={item.answer}
      filled={fixedSentence(item.es, item.wrongIndex, item.answer)}
      why={item.explain[contentLang] ?? item.explain.en}
      whyId="fix-explain"
      extra={item.tr[contentLang] ?? item.tr.en}
      learnedLang={learnedLang}
      strictAccents={strictAccents}
      onDone={onDone}
      onShown={onShown}
      endOnMiss={endOnMiss}
    />
  );
}

// ---------------------------------------------------------------- word bank
/** The bank words in a seeded mixed order (the data lists the right word first in most items). */
export function bankDisplayOrder(item: Pick<BankItem, 'id' | 'bank'>): string[] {
  return shuffleArray(item.bank, hashString(item.id));
}

export function BankDrillItem({ item, learnedLang, contentLang, strictAccents, onDone, onShown, endOnMiss, lessonBody, lessonTopic }:TypedProps<BankItem>) {
  const g = useGrammarColors();
  const s = t();
  const shownBank = useMemo(() => bankDisplayOrder(item), [item]);
  const head = (
    <>
      <ItemHead title={s.grammar.bankHint} />
      <View style={styles.wordRow}>
        {shownBank.map((w, i) => (
          <BrutalBox key={`${w}-${i}`} testID={`bank-word-${i}`} fill="paper" offset={2} boxStyle={styles.chip}>
            <Text style={[styles.chipText, { color: g.ink }]}>{w}</Text>
          </BrutalBox>
        ))}
      </View>
      <BrutalBox boxStyle={styles.promptBox}>
        <Text testID="bank-sentence-gap" style={[styles.promptText, { color: g.ink }]}>
          <GlossRuns text={item.es} />
        </Text>
      </BrutalBox>
    </>
  );
  return (
    <TypedItem
      prefix="bank"
      itemId={item.id}
      head={head}
      isRight={(typed) => isBankAnswerRight(typed, item, strictAccents, { learnedLang, body: lessonBody, topic: lessonTopic })}
      answer={item.answer}
      filled={filledSentence(item.es, item.answer)}
      why={item.why[contentLang] ?? item.why.en}
      whyId="bank-why"
      extra={item.tr[contentLang] ?? item.tr.en}
      learnedLang={learnedLang}
      strictAccents={strictAccents}
      onDone={onDone}
      onShown={onShown}
      endOnMiss={endOnMiss}
    />
  );
}

// ---------------------------------------------------------------- typed noun form (article + plural)
export function NounDrillItem({ item, learnedLang, contentLang, strictAccents, onDone, onShown, endOnMiss }: TypedProps<NounItem>) {
  const g = useGrammarColors();
  const head = (
    <>
      <ItemHead title={item.ask[contentLang] ?? item.ask.en} />
      <BrutalBox boxStyle={styles.promptBox}>
        <Text testID="noun-base" style={[styles.promptText, { color: g.ink }]}>
          <GlossRuns text={item.base} />
        </Text>
      </BrutalBox>
    </>
  );
  return (
    <TypedItem
      prefix="noun"
      itemId={item.id}
      head={head}
      isRight={(typed) => isNounAnswerRight(typed, item, strictAccents)}
      answer={item.answer}
      filled={item.answer}
      why={item.why[contentLang] ?? item.why.en}
      whyId="noun-why"
      learnedLang={learnedLang}
      strictAccents={strictAccents}
      onDone={onDone}
      onShown={onShown}
      endOnMiss={endOnMiss}
    />
  );
}

const styles = StyleSheet.create({
  body: { gap: 12 },
  head: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  headText: { fontSize: 12, fontWeight: '700', textTransform: 'uppercase', flexShrink: 1 },
  sentenceBox: { padding: 14 },
  wordRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: { paddingVertical: 8, paddingHorizontal: 10, minHeight: tapTarget, justifyContent: 'center' },
  chipText: { fontSize: 18, fontWeight: '600', flexShrink: 1 },
  dim: { opacity: 0.55 },
  note: { fontSize: 13, textAlign: 'center' },
  feedback: { padding: 14, gap: 6 },
  nightCard: { padding: 12, gap: 6 },
  nightRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 8 },
  nightLabel: { fontSize: 11, fontWeight: '700', textTransform: 'uppercase', minWidth: 70, paddingTop: 7 },
  nightBig: { fontSize: 18, fontWeight: '700', flexShrink: 1 },
  fixedLine: { fontSize: 20, fontWeight: '700' },
  writeSentence: { fontSize: 17, lineHeight: 24, fontWeight: '600' },
  explain: { fontSize: 14, lineHeight: 20, textAlign: 'center' },
  translation: { fontSize: 14, fontStyle: 'italic', textAlign: 'center' },
  next: { paddingVertical: 14, alignItems: 'center' },
  nextText: { fontSize: 16, fontWeight: '700', textTransform: 'uppercase' },
  inputBox: { padding: 0 },
  input: { paddingVertical: 12, paddingHorizontal: 14, fontSize: 18 },
  promptBox: { padding: 16 },
  promptText: { fontSize: 22, lineHeight: 29, fontWeight: '600' },
  clozeRow: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: 6, rowGap: 6 },
  clozeWord: { fontSize: 20, lineHeight: 30 },
  clozeBox: { paddingVertical: 2, paddingHorizontal: 6, minWidth: 84 },
  clozeInput: { fontSize: 18, paddingVertical: 4, minWidth: 72 },
});
