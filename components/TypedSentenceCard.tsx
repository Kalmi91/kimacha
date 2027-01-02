import { useEffect, useRef, useState, type ReactNode } from 'react';
import { ScrollView, StyleSheet, Keyboard, View, useWindowDimensions } from 'react-native';
import { Text } from '@/components/KText';
import { speak, speakAuto, stop as stopSpeech } from '@/lib/speech';
import type { VoiceGender } from '@/lib/neuralVoices';
import Colors from '@/constants/Colors';
import { useTheme } from '@/lib/ThemeContext';
import { useGrammarColors } from '@/lib/grammarColors';
import { Card } from '@/components/grammar/Brutal';
import ResultBadge from '@/components/ResultBadge';
import DockedAction, { DOCK_RESERVE } from '@/components/learn/DockedAction';
import { dockScrollInsets } from '@/components/learn/dockScrollInsets';
import SentenceGradeRow from '@/components/learn/SentenceGradeRow';
import { t } from '@/lib/i18n';
import { gradeSentenceAnswer, suggestedGrade, withoutLeadingSubjectPronoun } from '@/lib/pcicMatch';
import { charDiff, wordDiff } from '@/lib/charDiff';
import { useDiffStyles } from '@/lib/useDiffStyles';
import AnswerInput from '@/components/learn/AnswerInput';
import { stripSentencePunct } from '@/lib/sentenceCards';
import { keyboardDismissOnDrag } from '@/lib/keyboardTap';
import HintedSentence from '@/components/HintedSentence';
import SpeakButton from '@/components/SpeakButton';
import type { HintPiece } from '@/lib/sentenceHint';

interface Props {
  sourceSentence: string;
  targetSentence: string;
  // `typed` is the answer as typed (the Sentences tab credits its words one by one).
  onResult: (correct: boolean, typed: string) => void;
  // Speech locale of the learned language, the right sentence is read aloud.
  speechLocale?: string;
  // The prompt sentence (in the source language) is spoken when the card opens,
  // like the word card's prompt.
  sourceSpeechLocale?: string;
  // Same accent rule as the word card (Settings -> Difficulty).
  strictAccents?: boolean;
  // Code of the language the sentence is written in: Hungarian accents are never forgiven (lib/pcicMatch.ts).
  lang?: string;
  // the Check/Next bar is the same docked bar above the keyboard as on the
  // PCIC word card (DockedAction). The parent supplies the keyboard lift (useDockLift) and receives the
  // bar's height so that the 💬 button can sit above it; with default values it also renders on its own (in a test).
  dockLift?: number;
  // The keyboard is open: the scroller keeps its full height (see dockScrollInsets).
  keyboardOpen?: boolean;
  dockH?: number;
  onDockHeight?: (h: number) => void;
  // The word card's "Didn't know" / "Knew it" button row after Check (overrides the displayed grade).
  gradeButtons?: boolean;
  // Tap-a-word hints on the prompt sentence (Sentences tab, beta sentenceHint); see EasySentenceCard.
  sourceHints?: HintPiece[] | null;
  onSourceHint?: (ids: string[]) => void;
  // Listen-and-type step (Sentences tab, rung 2): the TARGET sentence is heard when the card opens and a big
  // 🔊 button replaces the prompt sentence, which (with its hints) is shown only once the answer is checked.
  listening?: boolean;
  // Sentences tab (FB569): no sentence is spoken by itself, only on a press of the 🔊 button (before Check the prompt, after it
  // the right sentence); the listening step still plays by itself. Off (default) = the Learn tab's behaviour: the prompt is
  // read when the card opens and the right sentence after Check.
  speakOnPress?: boolean;
  // Audio round B: every sentence this card speaks (target and source side) is spoken by this speaker, the sex of the
  // card's word voice (lib/cardSpeaker.ts), so the sentence pack finds its recording.
  speakerGender?: VoiceGender;
  // The two sentence modes (components/sentences/SentenceModes.tsx): what stands above the card, in the same scroller.
  top?: ReactNode;
  // Their own check (several good translations, lib/sentenceAnswers.ts); `best` is the right sentence that is shown.
  // `note`: a line under a right answer (a word had a slip in it).
  check?: (typed: string) => { ok: boolean; best: string; sameWords?: boolean; note?: string };
  // The prompt already stands above the card (a speech bubble): it is not repeated in it.
  hideSource?: boolean;
  // The bubble has its own speaker button.
  hideSpeak?: boolean;
  // What the speaker button says before and after the check; absent = the prompt, then the right sentence.
  spoken?: { text: string; locale: string };
  // The words in the empty field; absent = "Type the sentence".
  placeholder?: string;
  // Stands after the prompt in brackets, never spoken: who the sentence speaks to ("formal").
  promptNote?: string;
  // A line under a wrong answer: what comes next (from the answer as typed).
  wrongNote?: (typed: string) => string;
}

// The size of the two compared sentences (the marks need the contrast of this size).
const ANSWER_SIZE = 16;
/** Below this window height the checked card is set tighter. */
const SMALL_WINDOW = 700;

type Seg = { text: string; kind: 'ok' | 'wrong' | 'missing' };

// consecutive characters of the same kind become one segment (fewer nodes, one testID per mark).
function segments(chars: ReturnType<typeof charDiff>): Seg[] {
  const out: Seg[] = [];
  for (const d of chars) {
    const kind = d.missing ? 'missing' : d.wrong ? 'wrong' : 'ok';
    const last = out[out.length - 1];
    if (last && last.kind === kind) last.text += d.ch;
    else out.push({ text: d.ch, kind });
  }
  return out;
}

// Where a wrong answer differs: `typed` = the learner's answer (wrong letters, and the dropped ones as
// `missing`), `correct` = the correct sentence (kind 'wrong' = the part the answer lacks). Case is always
// forgiven; accents follow the card's check (strictAccents). The subject pronoun is optional, so an
// answer without it is compared to the sentence without it and the pronoun is never flagged.
function sentenceDiff(typed: string, target: string, strictAccents: boolean) {
  const fold = { case: true, accents: !strictAccents };
  const short = withoutLeadingSubjectPronoun(target);
  const flaws = (ref: string) => charDiff(typed, ref, fold).filter((d) => d.wrong).length;
  const ref = short !== null && flaws(short) < flaws(target) ? short : target;
  const full = target.trim();
  const head = ref === target ? '' : full.slice(0, full.length - ref.length);
  return {
    typed: segments(wordDiff(typed, ref, fold)),
    correct: segments([...[...head].map((ch) => ({ ch, wrong: false })), ...wordDiff(ref, typed, fold).filter((d) => !d.missing)]),
  };
}

export default function TypedSentenceCard({
  sourceSentence,
  targetSentence,
  onResult,
  speechLocale,
  sourceSpeechLocale,
  strictAccents = false,
  lang,
  dockLift = 0,
  keyboardOpen = false,
  dockH = DOCK_RESERVE,
  onDockHeight,
  gradeButtons = false,
  sourceHints,
  onSourceHint,
  listening = false,
  speakOnPress = false,
  speakerGender,
  top,
  check,
  hideSource = false,
  hideSpeak = false,
  spoken,
  placeholder,
  promptNote,
  wrongNote,
}: Props) {
  const { theme } = useTheme();
  const colors = Colors[theme];
  const g = useGrammarColors();
  const diff = useDiffStyles(ANSWER_SIZE);
  const s = t();

  const { height: windowH } = useWindowDimensions();

  const [typed, setTyped] = useState('');
  const [result, setResult] = useState<'correct' | 'wrong' | null>(null);
  // Check judged the answer wrong; the correct sentence is also shown after an override ("Knew it").
  const [missed, setMissed] = useState(false);
  // The right sentence on show: with a `check` the accepted one closest to the answer.
  const [shown, setShown] = useState(targetSentence);
  // From the last Check (Hungarian): accepted as another correct word order / wrong but the same words. Reset on the
  // next Check; the notes below also follow `result`, so a manual override hides the one that no longer fits.
  const [altOrder, setAltOrder] = useState(false);
  const [sameWords, setSameWords] = useState(false);
  const [note, setNote] = useState<string | undefined>();

  const say = (text: string, locale: string) => (speakerGender ? speak(text, locale, { gender: speakerGender }) : speak(text, locale));
  const sayAuto = (text: string, locale: string) => (speakerGender ? speakAuto(text, locale, { gender: speakerGender }) : speakAuto(text, locale));

  // A new sentence reads itself aloud, except right after the app opens (lib/speech.ts speakAuto).
  useEffect(() => {
    if (listening) {
      if (speechLocale) sayAuto(targetSentence, speechLocale);
    } else if (sourceSpeechLocale && !speakOnPress) sayAuto(sourceSentence, sourceSpeechLocale);
    return () => stopSpeech();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [listening, sourceSentence, sourceSpeechLocale, targetSentence, speechLocale]);

  const replay = () => {
    if (!speechLocale) return;
    stopSpeech();
    say(targetSentence, speechLocale);
  };

  const handleCheck = () => {
    Keyboard.dismiss();
    if (check) {
      const { ok, best, sameWords: moved, note: said } = check(typed);
      setNote(said);
      setSameWords(!!moved);
      setShown(best);
      setResult(ok ? 'correct' : 'wrong');
      setMissed(!ok);
      return;
    }
    // Graded like the word card, on the sentence without its punctuation (the
    // tile card drops it too).
    // An answer without the pronoun is also correct ("Como en casa." instead of "Yo como en casa.").
    // Hungarian also accepts the curated other word orders, except when listening (dictation: the heard order counts).
    const grade = gradeSentenceAnswer(stripSentencePunct(typed), stripSentencePunct(targetSentence), strictAccents, lang, {
      altOrders: lang === 'hu' && !listening,
    });
    const isCorrect = suggestedGrade(grade) === 'good';
    setAltOrder(!!grade.altOrder);
    setSameWords(!!grade.sameWords);
    setResult(isCorrect ? 'correct' : 'wrong');
    setMissed(!isCorrect);
    // The correct sentence is ALWAYS spoken, after a good and after a wrong answer alike (not with speakOnPress, except when listening).
    if (speechLocale && (listening || !speakOnPress)) {
      stopSpeech();
      say(targetSentence, speechLocale);
    }
  };

  // speakOnPress: the 🔊 button speaks what is in front of the learner: the prompt, and once checked the right sentence.
  const speakShown = () => {
    stopSpeech();
    if (spoken) say(spoken.text, spoken.locale);
    else if (result) {
      if (speechLocale) say(targetSentence, speechLocale);
    } else if (sourceSpeechLocale) say(sourceSentence, sourceSpeechLocale);
  };

  const dockInsets = dockScrollInsets(dockH, dockLift, keyboardOpen);
  const scroller = useRef<ScrollView>(null);

  // With something above the card the verdict falls below the fold too.
  const showEnd = () => {
    if (keyboardOpen || (top && result)) scroller.current?.scrollToEnd({ animated: true });
  };

  const afterWrong = result === 'wrong' ? wrongNote?.(typed) : undefined;

  // The correct sentence is shown after a miss; with something typed, it comes with the answer
  // marked up so the learner sees WHERE the mistake is (an empty answer has nothing to compare).
  const showCorrect = !!result && (result === 'wrong' || missed);
  const cmp = showCorrect && typed.trim().length > 0 ? sentenceDiff(typed, shown, strictAccents) : null;
  // A listening step shows the prompt once the answer was checked.
  const revealed = !listening || !!result;

  // With something above it the card is kept low, so that this stays in view with the keyboard and the accent keys open:
  // small padding, the speaker button beside the sentence.
  const compact = !!top;
  // A small phone (360 x 640) has no room for the verdict, the reason and the grade row in the usual spacing.
  const tight = compact && !!result && windowH < SMALL_WINDOW && styles.tight;
  const prompt = revealed && !hideSource && <HintedSentence text={promptNote ? `${sourceSentence} (${promptNote})` : sourceSentence} pieces={sourceHints} onHint={onSourceHint} style={[styles.sourceText, compact && styles.promptText, { color: colors.text }]} />;
  const speaker = speakOnPress && !listening && !hideSpeak && <SpeakButton testID="sentence-speak" onPress={speakShown} style={styles.speakBtn} iconStyle={styles.speakIcon} brutalStyle={styles.speakBrutal} />;

  // The input and the feedback stay in the scrollable card; Check / Next is
  // a bar docked to the bottom of the screen (a direct child of the parent's KeyboardAvoidingView,
  // like on the PCIC word card), on the keyboard's top edge.
  return (
    <>
      <ScrollView
        ref={scroller}
        style={[styles.scroll, { marginBottom: dockInsets.marginBottom }]}
        contentContainerStyle={{ paddingBottom: dockInsets.paddingBottom }}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode={keyboardDismissOnDrag()}
        // The answer field is the card's last row: with the keyboard open and a tall card above it, it sat behind the
        // docked bar and the learner typed blind. The bottom padding above keeps it just over the bar.
        onContentSizeChange={showEnd}
        // The bar takes its place from the scroller only when the keyboard has closed: on a phone that comes after the verdict.
        onLayout={showEnd}
      >
        {top}
        <Card classicStyle={[styles.card, compact && styles.low, tight]} boxStyle={[styles.brutalCard, compact && styles.low, tight]}>
          {listening && (
            <>
              <SpeakButton
                testID="sentence-listen-play"
                accessibilityLabel={s.sentenceTab.listenPlay}
                onPress={replay}
                size={96}
                fill="a"
                style={[styles.listenBtn, { backgroundColor: colors.accent }]}
                iconStyle={styles.listenIcon}
                brutalStyle={styles.speakBrutal}
              />
              {!result && <Text style={[styles.listenHint, { color: colors.tabIconDefault }]}>{s.sentenceTab.listenTypeHint}</Text>}
            </>
          )}
          {compact && (prompt || speaker) ? <View style={styles.promptRow}>{prompt}{speaker}</View> : <>{prompt}{speaker}</>}

          <AnswerInput
            target={lang ?? ''}
            cardKey={`${sourceSentence}|${targetSentence}`}
            style={[
              // main's field look: a centred 18 px line scrolled the start of a long answer out of view.
              { fontSize: 16, textAlign: 'left', paddingHorizontal: 12, paddingVertical: 10 },
              // "Type the sentence here in Hungarian" fits a 360 dp phone.
              !!placeholder && { fontSize: 15 },
              { borderColor: result === 'correct' ? colors.successFill : result === 'wrong' ? colors.danger : colors.tabIconDefault },
              g.brutal && result && { borderColor: result === 'correct' ? colors.successFill : colors.danger },
              // A right sentence gets a green frame only, no fill (Kálmán 2026-12-29).
              result === 'correct' && { borderWidth: 2 },
            ]}
            placeholder={placeholder ?? s.card.typeSentence}
            value={typed}
            onChangeText={setTyped}
            onSubmitEditing={result ? () => onResult(result === 'correct', typed) : handleCheck}
            // The checked answer stays as it was sent, right or wrong (Kálmán 2026-12-31): the right sentence stands under it.
            editable={!result}
          />

          {showCorrect && !cmp && <Text style={[styles.correctLine, { color: colors.successText }]}>{shown}</Text>}
          {cmp && (
            <View style={styles.compare}>
              <Text style={[styles.compareLabel, { color: colors.tabIconDefault }]}>{s.grammar.yourAnswer}</Text>
              <Text testID="sentence-diff-typed" style={[styles.correctLine, { color: colors.text }]}>
                {cmp.typed.map((sg, i) => (
                  <Text key={i} testID={sg.kind === 'ok' ? undefined : `sentence-diff-${sg.kind}`} style={sg.kind === 'ok' ? undefined : diff[sg.kind]}>{sg.text}</Text>
                ))}
              </Text>
              <Text style={[styles.compareLabel, { color: colors.tabIconDefault }]}>{s.grammar.correctAnswer}</Text>
              <Text testID="sentence-diff-correct" style={[styles.correctLine, { color: colors.successText }]}>
                {cmp.correct.map((sg, i) => (
                  <Text key={i} testID={sg.kind === 'ok' ? undefined : 'sentence-diff-correct-mark'} style={sg.kind === 'ok' ? undefined : diff.missing}>{sg.text}</Text>
                ))}
              </Text>
            </View>
          )}

          {/* the same correct / wrong indicator on every card (colour + shape + ✓/✗ + text). */}
          {result && <ResultBadge correct={result === 'correct'} label={result === 'correct' ? s.card.correct : s.card.wrong} align="center" noFigure />}
          {result === 'correct' && altOrder && (
            <Text testID="sentence-alt-order-note" style={[styles.note, { color: colors.tabIconDefault }]}>{s.card.altOrderNote(targetSentence)}</Text>
          )}
          {result === 'correct' && !!note && <Text testID="sentence-slip-note" style={[styles.note, { color: colors.tabIconDefault }]}>{note}</Text>}
          {result === 'wrong' && sameWords && (
            <Text testID="sentence-same-words-hint" style={[styles.note, { color: colors.tabIconDefault }]}>{s.card.sameWordsHint}</Text>
          )}

          {!!afterWrong && <Text testID="sentence-wrong-note" style={[styles.compareNote, { color: colors.tabIconDefault }]}>{afterWrong}</Text>}

          {result && gradeButtons && <SentenceGradeRow colors={colors} result={result} onOverride={(ok) => setResult(ok ? 'correct' : 'wrong')} />}
        </Card>
      </ScrollView>

      <DockedAction
        onPress={result ? () => onResult(result === 'correct', typed) : handleCheck}
        tone={result ? 'next' : 'check'}
        color={result ? (result === 'correct' ? colors.successFill : colors.danger) : undefined}
        bottom={dockLift}
        colors={colors}
        onHeight={onDockHeight}
      />
    </>
  );
}

const styles = StyleSheet.create({
  card: { borderRadius: 20, padding: 24, alignItems: 'center', minHeight: 280, gap: 16 },
  brutalCard: { padding: 24, alignItems: 'center', minHeight: 280, gap: 16 },
  promptRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, maxWidth: '100%', marginBottom: -8 },
  promptText: { flexShrink: 1, fontSize: 18 },
  // with something above it the card is only as tall as its content
  low: { minHeight: 0, padding: 12, gap: 14 },
  tight: { padding: 8, gap: 6 },
  compareNote: { fontSize: 14, textAlign: 'center' },
  scroll: { flex: 1 },
  sourceText: { fontSize: 20, fontWeight: '700', textAlign: 'center' },
  listenBtn: { width: 96, height: 96, borderRadius: 48, alignItems: 'center', justifyContent: 'center' },
  listenIcon: { fontSize: 44 },
  speakBtn: { alignSelf: 'center', padding: 4 },
  speakIcon: { fontSize: 22 },
  speakBrutal: { alignSelf: 'center' },
  listenHint: { fontSize: 14, fontWeight: '600', textAlign: 'center' },
  correctLine: { fontSize: ANSWER_SIZE, fontWeight: '600', textAlign: 'center' },
  note: { fontSize: 12, textAlign: 'center' },
  compare: { alignItems: 'center', gap: 2 },
  compareLabel: { fontSize: 11, fontWeight: '700', textTransform: 'uppercase', marginTop: 4 },
});
