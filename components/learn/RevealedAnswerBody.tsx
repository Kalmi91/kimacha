import { Pressable, StyleSheet, View, useWindowDimensions } from 'react-native';
import { Text } from '@/components/KText';

import Colors from '@/constants/Colors';
import { fontSize, fontWeight } from '@/constants/Theme';
import { speak, speakerGenderFor } from '@/lib/speech';
import { t } from '@/lib/i18n';
import { charDiff } from '@/lib/charDiff';
import { speechLang } from '@/lib/languages';
import type { PcicItem, PcicTarget } from '@/data/pcic';
import { router } from 'expo-router';
import { pcicAlternatives, typedSentenceForWord, type PcicGrade } from '@/lib/pcicMatch';
import { sourceFor, type Lang } from '@/lib/languagePair';
import { exampleIn, wordIn } from '@/lib/pcicItemText';
import SpeakButton from '@/components/SpeakButton';
import WordDifference from '@/components/learn/WordDifference';
import { wordDifferenceNotes } from '@/lib/learn/wordDifference';
import { useWideLayout } from '@/lib/useWideLayout';
import AnswerWordArt from '@/components/learn/AnswerWordArt';
import { useSadLook } from '@/components/SadVerdict';
import { SkinSpeakLabel } from '@/components/skins/Slots';
import { useDiffStyles } from '@/lib/useDiffStyles';
import { spainFormsInAnswer, spainFormsInCardSentence } from '@/lib/spainForms';

export function SpainFormLabel({ forms, label, color, testID }: {
  forms: string[];
  label: string;
  color: string;
  testID: string;
}) {
  if (forms.length === 0) return null;
  return (
    <Text testID={testID} accessible accessibilityLabel={`${label}: ${forms.join(', ')}`} style={[styles.spainLabel, { color }]}>
      {` 🇪🇸 ${label}: ${forms.join(', ')}`}
    </Text>
  );
}

// The inside of the result box (diff, correct answer + speaker, other forms, notes, example), shared by the Learn card
// (PcicRevealedAnswer) and the missed-words screen, so both show the same thing. The caller renders it in an AnswerFeedbackBox.
export default function RevealedAnswerBody({
  colors,
  s,
  typedAnswer,
  grade,
  nextGrade,
  currentItem,
  target,
  sourceLang,
  noArt,
  compact: noRoom,
  otherWords,
}: {
  colors: (typeof Colors)['light'];
  s: ReturnType<typeof t>;
  typedAnswer: string;
  grade: PcicGrade;
  nextGrade: 'again' | 'hard' | 'good' | 'easy' | null;
  currentItem: PcicItem;
  target: PcicTarget;
  sourceLang?: Lang;
  /** The box has no room for the word's picture. */
  noArt?: boolean;
  /** Still no room without the picture: the lines stand closer. */
  compact?: boolean;
  /** The other right words typed on this card before the answer. */
  otherWords?: readonly string[];
}) {
  const diff = useDiffStyles();
  // After a wrong answer the looks have the word's picture on top of the box: the lines stand closer to leave it the room.
  const wrongLook = !!useSadLook() && nextGrade !== 'good';
  const compact = noRoom || wrongLook;
  const notes = wordDifferenceNotes(currentItem, target, sourceLang ?? sourceFor(target), otherWords ?? [], nextGrade === 'good' ? typedAnswer : '');
  // On a laptop the notes and the picture together are taller than the window's card (a phone measures this: `noArt`).
  const wide = useWideLayout();
  const shortLaptop = useWindowDimensions().height < 850 && wide;
  const hideArt = noArt || (shortLaptop && notes.length > 0);
  const example = currentItem ? exampleIn(currentItem, target) : undefined;
  const exampleGloss = currentItem ? exampleIn(currentItem, sourceLang ?? sourceFor(target)) : undefined;
  const sentenceForms = target === 'es' || (sourceLang ?? sourceFor(target)) === 'es'
    ? spainFormsInCardSentence(currentItem)
    : [];

  // if the typed answer exactly matches the target letter for letter and accent
  // (ignoring case and edge whitespace), the green echo is left out, the
  // word is shown only once (the pink line with the speaker).
  const typedExact = typedAnswer.trim().toLowerCase() === grade.best.trim().toLowerCase();

  // if the answer has several alternatives (e.g. "el carro /
  // el coche"), the others are shown under the displayed correct form, so the learner knows which else is right.
  const alsoAlternatives = pcicAlternatives(wordIn(currentItem, target) ?? '').filter(
    (alt) => alt !== grade.best
  );
  // on an empty / wrong answer, the other accepted forms are shown next to the displayed form
  // in the same kind of row (not only in a small "also" row); on a right answer the "also" row stays.
  const answerColor = colors.tintText;
  const showAllAccepted = nextGrade !== 'good';

  return (
    <>
        {!typedExact && (
        <Text testID="pcic-diff-line" style={[styles.diffLine, compact && styles.compactDiff]}>
          {/* a right answer written another way (automobile for car) has no letters to correct */}
          {grade.match === 'exact' && nextGrade === 'good' ? <Text style={{ color: colors.successText }}>{typedAnswer}</Text> : charDiff(typedAnswer, grade.best, { case: true, accents: false }).map((d, i) => (
            <Text
              key={i}
              style={
                d.missing
                  ? diff.missing
                  : d.wrong
                    ? diff.wrong
                    : { color: nextGrade === 'good' ? colors.successText : colors.text }
              }
            >
              {d.ch}
            </Text>
          ))}
        </Text>
        )}
        <View style={[styles.answerRow, compact && styles.compactRow]}>
          <Text testID="pcic-correct-answer" variant="word" style={[styles.correctAnswer, { color: answerColor }]}>
            {grade.best}
            <SpainFormLabel forms={target === 'es' ? spainFormsInAnswer(grade.best) : []} label={s.pcic.spainLabel} color={colors.text} testID="pcic-answer-spain" />
          </Text>
          <View style={[{ alignItems: 'center' }, styles.answerSpeak]}>
            <SpeakButton testID="pcic-correct-speak" onPress={() => speak(grade.best, speechLang(target))} style={styles.speakBtn} iconStyle={styles.speakIcon} />
            <SkinSpeakLabel />
          </View>
        </View>
        {showAllAccepted && alsoAlternatives.map((alt, i) => (
          <View key={alt} style={[styles.answerRow, compact && styles.compactRow]}>
            <Text testID={`pcic-correct-answer-${i + 2}`} variant="word" style={[styles.correctAnswer, { color: answerColor }]}>
              {alt}
              <SpainFormLabel forms={target === 'es' ? spainFormsInAnswer(alt) : []} label={s.pcic.spainLabel} color={colors.text} testID={`pcic-alternative-spain-${i}`} />
            </Text>
            <View style={[{ alignItems: 'center' }, styles.answerSpeak]}>
              <SpeakButton testID={`pcic-correct-speak-${i + 2}`} onPress={() => speak(alt, speechLang(target))} style={styles.speakBtn} iconStyle={styles.speakIcon} />
              <SkinSpeakLabel />
            </View>
          </View>
        ))}
        {!showAllAccepted && alsoAlternatives.length > 0 && (
          <Text testID="learn-also" style={[styles.alsoLine,{ color: colors.tabIconDefault }]}>
            {s.pcic.alsoLabel}:{' '}
            {alsoAlternatives.map((alt, i) => (
              <Text key={alt}>
                {i > 0 ? ' · ' : ''}
                <Text style={styles.alsoAlt}>{alt}</Text>
                <SpainFormLabel forms={target === 'es' ? spainFormsInAnswer(alt) : []} label={s.pcic.spainLabel} color={colors.text} testID={`pcic-also-spain-${i}`} />
              </Text>
            ))}
          </Text>
        )}
        <WordDifference notes={notes} color={colors.text} compact={compact} />
        {target === 'hu' && (
          <Pressable accessibilityRole="button" testID="pcic-hu-abc-link" onPress={() => router.push('/grammar/kiejtes-abc' as never)}>
            <Text style={[styles.accentNote, { color: answerColor }]}>{s.huAccentIntro.lesson} ›</Text>
          </Pressable>
        )}
        {/* accent strictness OFF + accent-only mismatch
            -> besides the yellow marking in the diff, it is also stated explicitly as counting for 100%. */}
        {grade.accentOnly && (
          <Text testID="pcic-accent-note" style={[styles.accentNote,{ color: colors.tabIconDefault }]}>{s.pcic.accentForgiven}</Text>
        )}
        {/* Hungarian sentence: a curated other word order was accepted, or the same words in an unlisted order were not. */}
        {grade.altOrder && (
          <Text testID="pcic-alt-order-note" style={[styles.accentNote, { color: colors.tabIconDefault }]}>{s.card.altOrderNote(grade.best)}</Text>
        )}
        {grade.sameWords && (
          <Text testID="pcic-same-words-hint" style={[styles.accentNote, { color: colors.tabIconDefault }]}>{s.card.sameWordsHint}</Text>
        )}
        {nextGrade !== 'good' && currentItem.kind !== 'sentence' && typedSentenceForWord(typedAnswer, grade.best) && (
          <Text testID="pcic-word-only-hint" style={[styles.accentNote,{ color: colors.tabIconDefault }]}>{s.pcic.wordOnlyHint}</Text>
        )}
        {!hideArt && !wrongLook && <AnswerWordArt item={currentItem} />}
        {/* example sentence under the solution, only after Check
            and only if there is a match in the corpus (currentItem.exampleEs).
            It is in the target language, the other language is the gloss. */}
        {example && (
          <>
            <View style={[styles.frontRow, styles.exampleRow, compact && styles.compactExample]}>
              <Text testID="pcic-example" style={[styles.exampleEs, { color: colors.text }]}>{example}</Text>
              <View style={{ alignItems: 'center' }}>
                <SpeakButton testID="pcic-example-speak" onPress={() => speak(example, speechLang(target), { gender: speakerGenderFor(grade.best, speechLang(target)) })} style={styles.speakBtn} iconStyle={styles.speakIcon} />
                <SkinSpeakLabel />
              </View>
            </View>
            {target === 'es' && <SpainFormLabel forms={sentenceForms} label={s.pcic.spainLabel} color={colors.text} testID="pcic-example-spain" />}
            <Text testID="pcic-example-gloss" style={[styles.exampleEn, { color: colors.tabIconDefault }]}>{exampleGloss}</Text>
            {target !== 'es' && <SpainFormLabel forms={sentenceForms} label={s.pcic.spainLabel} color={colors.text} testID="pcic-example-gloss-spain" />}
          </>
        )}
    </>
  );
}

const styles = StyleSheet.create({
  spainLabel: {
    fontSize: fontSize.xs,
    fontWeight: fontWeight.semibold,
    textAlign: 'center',
  },
  // there must be a visible gap between the "Not quite!" badge and the typed (wrong) word (it used to be 0 px, the two elements touched).
  diffLine: {
    fontSize: 20,
    fontWeight: '700',
    textAlign: 'center',
    letterSpacing: 1,
    marginTop: 12,
    marginBottom: 6,
  },
  compactDiff: { marginTop: 4, marginBottom: 2 },
  // as high as the speaker button, which stands outside the text's flow: the buttons of two rows must not touch.
  compactRow: { marginTop: 2, minHeight: 36, alignItems: 'center' },
  compactExample: { marginTop: 4 },
  correctAnswer: {
    flex: 1,
    flexShrink: 1,
    fontSize: 22,
    fontWeight: '600',
    textAlign: 'center',
  },
  frontRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
    marginTop: 8,
  },
  // correct answer: text centered on the full width, the speaker sits at the right edge without shifting it (equal padding both sides).
  answerRow: {
    flexDirection: 'row',
    alignSelf: 'stretch',
    justifyContent: 'center',
    paddingHorizontal: 48,
    marginTop: 8,
  },
  answerSpeak: {
    position: 'absolute',
    right: 0,
    top: 0,
  },
  // "also: b · c" row under the correct form.
  alsoLine: {
    fontSize: 13,
    textAlign: 'center',
    marginTop: 4,
  },
  alsoAlt: {
    fontWeight: '700',
  },
  // "Missing accent, counted as correct" row.
  accentNote: {
    fontSize: 12,
    textAlign: 'center',
    marginTop: 4,
  },
  // example sentence under the solution, after Check.
  exampleRow: {
    marginTop: 12,
  },
  exampleEs: {
    flex: 1,
    flexShrink: 1,
    fontSize: 16,
    fontWeight: '700',
    textAlign: 'center',
  },
  exampleEn: {
    fontSize: 13,
    textAlign: 'center',
    marginTop: 4,
  },
  speakBtn: {
    padding: 4,
    flexShrink: 0,
  },
  speakIcon: {
    fontSize: 22,
  },
});
