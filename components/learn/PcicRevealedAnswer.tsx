import { Pressable, StyleSheet, View } from 'react-native';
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
import { sm2PreviewDays, type Sm2Card, type Sm2Grade } from '@/lib/sm2';
import AnswerFeedbackBox from '@/components/grammar/AnswerFeedbackBox';
import { useGrammarColors } from '@/lib/grammarColors';
import { BrutalBox, actionTextColor, useButtonVariant } from '@/components/grammar/Brutal';
import SpeakButton from '@/components/SpeakButton';
import { SkinSpeakLabel } from '@/components/skins/Slots';
import { legibleOn, textContrastMin } from '@/constants/Skins';
import { useDiffStyles } from '@/lib/useDiffStyles';
import { useSkin } from '@/lib/useSkin';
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

// the revealed-state block of the PCIC card
// (extracted from app/(tabs)/index.tsx, split by responsibility, no
// behaviour change): the post-Check diff + correct form + example sentence, and the
// Didn't know / Knew it button row. The caller only renders it when `grade` is truthy.

// The old (pre-PR #27) button row order: Didn't know, Knew it.
const GRADES: Sm2Grade[] = ['again', 'good'];

export default function PcicRevealedAnswer({
  colors,
  s,
  typedAnswer,
  grade,
  nextGrade,
  current,
  currentItem,
  today,
  target,
  sourceLang,
  onGrade,
}: {
  colors: (typeof Colors)['light'];
  s: ReturnType<typeof t>;
  typedAnswer: string;
  grade: PcicGrade;
  nextGrade: Sm2Grade | null;
  current: Sm2Card;
  currentItem: PcicItem;
  today: string;
  // which direction is active, so the reveal (read-aloud,
  // example sentence, meaning list) shows the target language, not always Spanish.
  target: PcicTarget;
  // the prompt language (the example sentence's translation is shown in it); defaults to the target's usual counterpart.
  sourceLang?: Lang;
  onGrade: (g: Sm2Grade) => void;
}) {
  // The old button row's interval preview per grade (lib/sm2.ts
  // sm2PreviewDays), formatted with i18n (not only in Hungarian).
  const g = useGrammarColors();
  const { skin } = useSkin();
  const diff = useDiffStyles();
  const variant = useButtonVariant();
  const stacked = variant === 'stacked';
  const previewDays = sm2PreviewDays(current, today);
  const previews = Object.fromEntries(
    GRADES.map((g) => [g, previewDays[g] === 0 ? s.pcic.intervalToday : s.pcic.intervalDays(previewDays[g])])
  ) as Record<Sm2Grade, string>;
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
  const answerColor = legibleOn(colors.tint, colors.card, textContrastMin(skin, 'word', 22, true));
  const showAllAccepted = nextGrade !== 'good';

  return (
    <>
      {/* a single right / wrong signal, identical on every card: the answer box (border + ✓/✗ + text). */}
      <AnswerFeedbackBox correct={nextGrade === 'good'} testID="pcic-result-box" badgeTestID="pcic-result-badge" style={[styles.resultSection, g.soft && styles.resultSectionLeft]}>
        {!typedExact && (
        <Text testID="pcic-diff-line" style={[styles.diffLine, g.soft && styles.leftText]}>
          {charDiff(typedAnswer, grade.best, { case: true, accents: false }).map((d, i) => (
            <Text
              key={i}
              style={
                d.missing
                  ? diff.missing
                  : d.wrong
                    ? diff.wrong
                    : { color: nextGrade === 'good' ? colors.successFill : colors.text }
              }
            >
              {d.ch}
            </Text>
          ))}
        </Text>
        )}
        <View style={[styles.answerRow, g.soft && styles.answerRowLeft]}>
          <Text testID="pcic-correct-answer" variant="word" style={[styles.correctAnswer, g.soft && styles.leftText, { color: answerColor }]}>
            {grade.best}
            <SpainFormLabel forms={target === 'es' ? spainFormsInAnswer(grade.best) : []} label={s.pcic.spainLabel} color={colors.text} testID="pcic-answer-spain" />
          </Text>
          <View style={[{ alignItems: 'center' }, styles.answerSpeak]}>
            <SpeakButton testID="pcic-correct-speak" onPress={() => speak(grade.best, speechLang(target))} style={styles.speakBtn} iconStyle={styles.speakIcon} />
            <SkinSpeakLabel />
          </View>
        </View>
        {showAllAccepted && alsoAlternatives.map((alt, i) => (
          <View key={alt} style={[styles.answerRow, g.soft && styles.answerRowLeft]}>
            <Text testID={`pcic-correct-answer-${i + 2}`} variant="word" style={[styles.correctAnswer, g.soft && styles.leftText, { color: answerColor }]}>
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
          <Text testID="learn-also" style={[styles.alsoLine, g.soft && styles.leftText, { color: colors.tabIconDefault }]}>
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
        {target === 'hu' && (
          <Pressable accessibilityRole="button" testID="pcic-hu-abc-link" onPress={() => router.push('/grammar/kiejtes-abc' as never)}>
            <Text style={[styles.accentNote, g.soft && styles.leftText, { color: answerColor }]}>{s.huAccentIntro.lesson} ›</Text>
          </Pressable>
        )}
        {/* accent strictness OFF + accent-only mismatch
            -> besides the yellow marking in the diff, it is also stated explicitly as counting for 100%. */}
        {grade.accentOnly && (
          <Text testID="pcic-accent-note" style={[styles.accentNote, g.soft && styles.leftText, { color: colors.tabIconDefault }]}>{s.pcic.accentForgiven}</Text>
        )}
        {/* Hungarian sentence: a curated other word order was accepted, or the same words in an unlisted order were not. */}
        {grade.altOrder && (
          <Text testID="pcic-alt-order-note" style={[styles.accentNote, { color: colors.tabIconDefault }]}>{s.card.altOrderNote(grade.best)}</Text>
        )}
        {grade.sameWords && (
          <Text testID="pcic-same-words-hint" style={[styles.accentNote, { color: colors.tabIconDefault }]}>{s.card.sameWordsHint}</Text>
        )}
        {nextGrade !== 'good' && currentItem.kind !== 'sentence' && typedSentenceForWord(typedAnswer, grade.best) && (
          <Text testID="pcic-word-only-hint" style={[styles.accentNote, g.soft && styles.leftText, { color: colors.tabIconDefault }]}>{s.pcic.wordOnlyHint}</Text>
        )}
        {/* example sentence under the solution, only after Check
            and only if there is a match in the corpus (currentItem.exampleEs).
            It is in the target language, the other language is the gloss. */}
        {example && (
          <>
            <View style={[styles.frontRow, styles.exampleRow]}>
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
      </AnswerFeedbackBox>

      {/* the old (pre-PR #27) Knew it / Didn't know
          button row is back, with the interval preview; the tap decides and
          grades, even after an empty submit. */}
      <View testID="pcic-grades" style={[styles.gradesRow, g.brutal && styles.brutalGradesRow, g.brutal && stacked && styles.gradesStacked]}>
        {GRADES.map((gr) => {
          const isPre = nextGrade === gr;
          if (g.brutal) {
            // box (good = b, again = a). The two buttons are
            // identical (same shadow offset, the row spans the card's full width).
            // The theme's button variant: senior = stacked + icon, zen = text only,
            // the "Knew it" underlined.
            const fill = gr === 'good' ? 'b' : 'a';
            const labelColor = actionTextColor(g, fill, variant);
            return (
              <BrutalBox
                key={gr}
                testID={`pcic-grade-${gr}`}
                fill={fill}
                offset={2}
                action
                style={stacked ? styles.brutalGradeStacked : styles.brutalGrade}
                boxStyle={stacked ? styles.brutalGradeBoxStacked : styles.brutalGradeBox}
                onPress={() => onGrade(gr)}
              >
                <Text
                  style={[
                    styles.gradeLabel,
                    { color: labelColor, fontWeight: g.soft ? '600' : '500', textTransform: g.soft ? 'none' : 'uppercase' },
                    variant === 'text' && gr === 'good' && styles.gradeUnderline,
                  ]}
                >
                  {stacked ? `${gr === 'good' ? '✓' : '✗'}  ${s.pcic[gr]}` : s.pcic[gr]}
                </Text>
                <Text style={[styles.gradePreview, { color: labelColor }]}>{previews[gr]}</Text>
              </BrutalBox>
            );
          }
          return (
            <Pressable
              key={gr}
              testID={`pcic-grade-${gr}`}
              style={({ pressed }) => [
                styles.gradeBtn,
                {
                  backgroundColor: legibleOn(pressed ? (gr === 'good' ? colors.successFill : '#EF4444') : gr === 'good' ? '#38BDF8' : '#1D4ED8', '#FFFFFF'),
                  borderColor: pressed ? (gr === 'good' ? colors.successFill : '#EF4444') : isPre ? colors.text : 'transparent',
                  borderWidth: isPre ? 3 : 1,
                },
              ]}
              onPress={() => onGrade(gr)}
            >
              <Text style={styles.gradeLabel}>{s.pcic[gr]}</Text>
              <Text style={styles.gradePreview}>{previews[gr]}</Text>
            </Pressable>
          );
        })}
      </View>
    </>
  );
}

const styles = StyleSheet.create({
  spainLabel: {
    fontSize: fontSize.xs,
    fontWeight: fontWeight.semibold,
    textAlign: 'center',
  },
  // alignSelf: the card centres its children, so without it the box shrinks to the badge and the answer wraps letter by letter.
  resultSection: {
    alignSelf: 'stretch',
    alignItems: 'center',
    marginTop: 16,
  },
  // Night: the box children stretch to the full width so the title and the diff line sit at the left.
  resultSectionLeft: {
    alignItems: 'stretch',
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
  // Night: the content under the title is left-aligned; the right padding stays so the text never runs under the speaker.
  answerRowLeft: {
    justifyContent: 'flex-start',
    paddingLeft: 0,
  },
  leftText: {
    textAlign: 'left',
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
  gradesRow: {
    flexDirection: 'row',
    gap: 8,
    marginTop: 24,
  },
  brutalGradesRow: { alignSelf: 'stretch' },
  brutalGrade: { flex: 1 },
  brutalGradeBox: { flex: 1, paddingVertical: 8, alignItems: 'center', justifyContent: 'center' },
  // Senior: the two buttons stacked, full width.
  gradesStacked: { flexDirection: 'column' },
  brutalGradeStacked: { alignSelf: 'stretch' },
  brutalGradeBoxStacked: { paddingVertical: 10, alignItems: 'center', justifyContent: 'center' },
  gradeUnderline: { textDecorationLine: 'underline' },
  gradeBtn: {
    flex: 1,
    borderRadius: 12,
    paddingVertical: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  gradeLabel: {
    fontSize: 14,
    fontWeight: '700',
    textAlign: 'center',
    color: '#FFFFFF',
  },
  gradePreview: {
    fontSize: 11,
    marginTop: 2,
    textAlign: 'center',
    color: '#FFFFFF',
  },
});
