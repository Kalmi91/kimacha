import { useEffect, useRef, useState } from 'react';
import { Keyboard, Platform, ScrollView, StyleSheet, View } from 'react-native';
import { Text } from '@/components/KText';

import Colors from '@/constants/Colors';
import { fontSize, fontWeight, radius, spacing } from '@/constants/Theme';
import { Card } from '@/components/grammar/Brutal';
import ResultBadge from '@/components/ResultBadge';
import AnswerCompare from '@/components/grammar/AnswerCompare';
import { charDiff } from '@/lib/charDiff';
import AnswerInput from '@/components/learn/AnswerInput';
import { useDockedAction } from '@/components/learn/DockSlot';
import { useGrammarColors } from '@/lib/grammarColors';
import { t } from '@/lib/i18n';
import { gradePcicAnswer, gradeSentenceAnswer, suggestedGrade } from '@/lib/pcicMatch';
import { strictAnswerMatch } from '@/lib/answerMatch';
import { stripSentencePunct } from '@/lib/sentenceCards';
import { useTheme } from '@/lib/ThemeContext';
import ExamButton from './ExamButton';
import InlineAction from '@/components/learn/InlineAction';
import TermPopup from './TermPopup';

// word or sentence typing. After a correct answer there is NO feedback, the exam moves on; after a
// wrong (or "I don't know") answer it shows the correct one, and "Next" moves on. No sound: the
// exam has no listening.
type Props = {
  prompt: string;
  /** Extra space under the buttons (a floating button of the screen must not sit on them). */
  bottomPad?: number;
  /** A short sentence for a word with several meanings; the `*marked*` part is highlighted. */
  hint?: string;
  answer: string;
  /** Further accepted answers (e.g. for the sentence transformation of the grammar test); after a wrong answer `answer` is shown. */
  accept?: string[];
  /** A word card: whether a typed word that is none of the accepted answers is a right translation of the prompt too. */
  alsoRight?: (typed: string) => boolean;
  sentence: boolean;
  /** Code of the learned language, for the placeholder caption. */
  targetLang: string;
  strictAccents: boolean;
  /** German only: the umlaut and the ß are the thing asked (a grammar form), so dropping the dots is wrong even while accents are forgiven. */
  keepUmlauts?: boolean;
  /** The result is handed over at once (`onDone(correct)`), without the card's own reveal and Next: for a screen that shows the answer itself. */
  instant?: boolean;
  /** After a wrong typed answer: the learner's own text and the right one one under the other, the differing letters marked (the grammar tests). */
  showDiff?: boolean;
  /** FB861: a grammar term inside the prompt; tapping it shows its definition in a window, and the task counts as wrong from then on. */
  term?: { text: string; definition: string };
  /** `given`: what was typed (absent for "I don't know"). `lookedUp`: the term was looked up, so `correct` is false; what the answer itself was. */
  onDone: (correct: boolean, given?: string, lookedUp?: LookedUp) => void;
};

export type LookedUp = 'right' | 'wrong';

/** How far to scroll so the card's bottom (the field) clears the docked bar: 0 for a card that already fits. */
export function keyboardScrollY(cardBottom: number, viewportHeight: number, padBottom: number): number {
  return Math.max(0, cardBottom - (viewportHeight - padBottom) + 8);
}

export default function ExamTypeCard({ prompt, bottomPad, hint, answer, accept, alsoRight, sentence, targetLang, strictAccents, keepUmlauts = false, term, instant = false, showDiff = false, onDone }: Props) {
  const { theme } = useTheme();
  const colors = Colors[theme];
  const g = useGrammarColors();
  const s = t();
  const [typed, setTyped] = useState('');
  const [termOpen, setTermOpen] = useState(false);
  const [lookedUp, setLookedUp] = useState(false);
  const termAt = term ? prompt.indexOf(term.text) : -1;
  const [missed, setMissed] = useState(false);
  // the level tests: with the keyboard open the field can sit behind the docked Check bar, so the body scrolls when the
  // keyboard comes up, but only as far as the card's bottom needs (a short card never moves, the prompt stays in view)
  const scrollRef = useRef<ScrollView>(null);
  const cardBottom = useRef(0);
  const viewportH = useRef(0);
  const padRef = useRef(0);
  useEffect(() => {
    if (!instant) return;
    const sub = Keyboard.addListener(Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow', () => {
      setTimeout(() => {
        const y = keyboardScrollY(cardBottom.current, viewportH.current, padRef.current);
        if (y > 0) scrollRef.current?.scrollTo({ y, animated: false });
      }, 50);
    });
    return () => sub.remove();
  }, [instant]);

  const check = () => {
    const ok = [answer, ...(accept ?? [])].some((target) => {
      if (keepUmlauts && targetLang === 'de') return strictAnswerMatch(typed, target, { lang: 'de', keepUmlauts: true, strictAccents });
      const grade = sentence
        ? gradeSentenceAnswer(stripSentencePunct(typed), stripSentencePunct(target), strictAccents, targetLang)
        : gradePcicAnswer(typed, target, strictAccents, targetLang);
      return suggestedGrade(grade) === 'good';
    }) || !!alsoRight?.(typed);
    if (lookedUp && (ok || instant)) onDone(false, typed, ok ? 'right' : 'wrong');
    else if (ok || instant) onDone(ok, typed);
    else setMissed(true);
  };
  const giveUp = () => (instant ? (lookedUp ? onDone(false, undefined, 'wrong') : onDone(false)) : setMissed(true));

  // Check (and Next after a wrong answer) is a bar docked above the keyboard, as on the word card (DockSlot).
  const { docked, padBottom } = useDockedAction(
    missed
      ? { tone: 'next', testID: 'exam-next', onPress: () => onDone(false, typed) }
      : { tone: 'check', testID: 'exam-check', disabled: typed.trim().length === 0, onPress: check }
  );

  useEffect(() => {
    padRef.current = padBottom;
  }, [padBottom]);

  // with several accepted forms the learner's text is compared to the nearest one (the same rule as the drill's transform item).
  const closest = [answer, ...(accept ?? [])].reduce((best, c) => {
    const wrongCount = (x: string) => charDiff(typed, x, { case: true, accents: false }).filter((d) => d.wrong).length;
    return wrongCount(c) < wrongCount(best) ? c : best;
  }, answer);

  return (
    <ScrollView
      ref={scrollRef}
      onLayout={(e) => {
        viewportH.current = e.nativeEvent.layout.height;
      }}
      contentContainerStyle={[styles.scroll, bottomPad ? { paddingBottom: bottomPad } : null]}
      keyboardShouldPersistTaps="handled"
    >
      <View
        testID="exam-card-box"
        onLayout={(e) => {
          cardBottom.current = e.nativeEvent.layout.y + e.nativeEvent.layout.height;
        }}
      >
      <Card classicStyle={styles.card} boxStyle={styles.brutalCard}>
        <Text testID="exam-prompt" style={[styles.prompt, { color: colors.text }]}>
          {termAt === -1 || !term ? (
            prompt
          ) : (
            <>
              {prompt.slice(0, termAt)}
              <Text
                testID="exam-term"
                accessibilityRole="button"
                accessibilityHint={s.grammar.termHint}
                onPress={() => {
                  setLookedUp(true);
                  setTermOpen(true);
                }}
                style={{ textDecorationLine: 'underline' }}
              >
                {term.text}
              </Text>
              {prompt.slice(termAt + term.text.length)}
            </>
          )}
        </Text>
        {term && termOpen ? (
          <TermPopup definition={term.definition} onClose={() => setTermOpen(false)} />
        ) : null}
        {hint ? (
          <Text testID="exam-hint" style={[styles.hint, { color: colors.textMuted }]}>
            {hint.split('*').map((part, i) =>
              i % 2 === 1 ? (
                <Text key={i} style={{ color: colors.text, fontWeight: fontWeight.bold }}>
                  {part}
                </Text>
              ) : (
                part
              ),
            )}
          </Text>
        ) : null}
        <AnswerInput
          target={targetLang}
          cardKey={prompt}
          testID="exam-input"
          style={{ borderColor: missed ? colors.danger : colors.border }}
          placeholder={sentence ? s.card.typeSentence : s.card.typeIn(targetLang)}
          value={typed}
          onChangeText={setTyped}
          onSubmitEditing={missed ? () => onDone(false, typed) : check}
          editable={!missed}
        />
        {missed && (
          <View style={styles.reveal}>
            <ResultBadge correct={false} label={s.games.wrongFeedback} />
            {showDiff && typed.trim() !== '' ? (
              <AnswerCompare typed={typed} correct={closest} g={g} />
            ) : (
              <>
                <Text style={[styles.revealLabel, { color: colors.textMuted }]}>{s.exam.correctAnswer}</Text>
                <Text testID="exam-correct-answer" style={[styles.revealText, { color: colors.successText }]}>
                  {answer}
                </Text>
              </>
            )}
          </View>
        )}
      </Card>
      </View>
      {missed ? (
        docked ? null : <InlineAction tone="next" testID="exam-next" onPress={() => onDone(false, typed)} />
      ) : (
        <>
          {docked ? null : <InlineAction tone="check" testID="exam-check" onPress={check} disabled={typed.trim().length === 0} />}
          <ExamButton testID="exam-dont-know" secondary label={s.exam.dontKnow} onPress={giveUp} />
        </>
      )}
      {docked ? <View style={{ height: padBottom }} /> : null}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  scroll: { padding: spacing.lg, gap: spacing.md },
  card: { borderRadius: radius.lg, padding: spacing.lg, gap: spacing.md },
  brutalCard: { padding: spacing.lg, gap: spacing.md },
  prompt: { fontSize: fontSize.xl, fontWeight: fontWeight.bold, textAlign: 'center' },
  hint: { fontSize: fontSize.sm, textAlign: 'center' },
  reveal: { gap: spacing.xs },
  revealLabel: { fontSize: fontSize.sm, textAlign: 'center' },
  revealText: { fontSize: fontSize.lg, fontWeight: fontWeight.semibold, textAlign: 'center' },
});
