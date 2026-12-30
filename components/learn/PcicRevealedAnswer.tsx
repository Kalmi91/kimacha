import { Pressable, StyleSheet, View } from 'react-native';
import { Text } from '@/components/KText';

import Colors from '@/constants/Colors';
import { t } from '@/lib/i18n';
import type { PcicItem, PcicTarget } from '@/data/pcic';
import type { PcicGrade } from '@/lib/pcicMatch';
import type { Lang } from '@/lib/languagePair';
import { sm2PreviewDays, type Sm2Card, type Sm2Grade } from '@/lib/sm2';
import AnswerFeedbackBox from '@/components/grammar/AnswerFeedbackBox';
import { useWrongAnswerPicture } from '@/components/learn/AnswerWordArt';
import { useGrammarColors } from '@/lib/grammarColors';
import { useSkin } from '@/lib/useSkin';
import { BrutalBox, actionTextColor, useButtonVariant } from '@/components/grammar/Brutal';
import { legibleOn } from '@/constants/Skins';
import RevealedAnswerBody, { SpainFormLabel } from '@/components/learn/RevealedAnswerBody';

export { SpainFormLabel };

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
  show,
  noArt,
  compact,
  otherWords,
  shrink = 0,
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
  /** Wide window: only the answer box, or only the grade buttons (they stand under the question there). */
  show?: 'answer' | 'grades';
  /** The box has no room for the right answer's picture. */
  noArt?: boolean;
  /** So many dp are missing: a wrong answer's picture gives them up. */
  shrink?: number;
  /** Still no room without the picture: the lines of the box stand closer. */
  compact?: boolean;
  /** The other right words typed on this card before the answer. */
  otherWords?: readonly string[];
}) {
  // The old button row's interval preview per grade (lib/sm2.ts
  // sm2PreviewDays), formatted with i18n (not only in Hungarian).
  const g = useGrammarColors();
  const variant = useButtonVariant();
  const stacked = variant === 'stacked';
  const { look } = useSkin().skin;
  const picture = useWrongAnswerPicture(currentItem, shrink);
  const previewDays = sm2PreviewDays(current, today);
  const previews = Object.fromEntries(
    GRADES.map((g) => [g, previewDays[g] === 0 ? s.pcic.intervalToday : s.pcic.intervalDays(previewDays[g])])
  ) as Record<Sm2Grade, string>;
  return (
    <>
      {/* a single right / wrong signal, identical on every card: the answer box (border + ✓/✗ + text). */}
      {show !== 'grades' && <AnswerFeedbackBox correct={nextGrade === 'good'} testID="pcic-result-box" badgeTestID="pcic-result-badge" frame picture={compact ? null : picture} style={[styles.resultSection, show === 'answer' && styles.beside, compact && styles.compactBox]}>
        <RevealedAnswerBody colors={colors} s={s} typedAnswer={typedAnswer} grade={grade} nextGrade={nextGrade} currentItem={currentItem} target={target} sourceLang={sourceLang} noArt={noArt} compact={compact} otherWords={otherWords} />
      </AnswerFeedbackBox>}

      {/* the old (pre-PR #27) Knew it / Didn't know
          button row is back, with the interval preview; the tap decides and
          grades, even after an empty submit. */}
      {show !== 'answer' && <View testID="pcic-grades" style={[styles.gradesRow, g.brutal && styles.brutalGradesRow, g.brutal && stacked && styles.gradesStacked, show === 'grades' && styles.under, noArt && styles.closerGrades, compact && styles.compactGrades]}>
        {GRADES.map((gr) => {
          const isPre = nextGrade === gr;
          if (g.brutal) {
            // box (good = b, again = a). The two buttons are
            // identical (same shadow offset, the row spans the card's full width).
            // The theme's button variant: senior = stacked + icon, zen = text only,
            // the "Knew it" underlined.
            // Every look but Night: "Knew it" is the filled button, the other one white with a frame (red reads as wrong).
            const filled = !!look && look !== 'night';
            const fill = !filled ? (gr === 'good' ? 'b' : 'a') : gr === 'good' ? 'a' : 'paper';
            const labelColor = actionTextColor(g, fill, variant);
            return (
              <BrutalBox
                key={gr}
                testID={`pcic-grade-${gr}`}
                fill={fill}
                offset={2}
                action
                style={stacked ? styles.brutalGradeStacked : styles.brutalGrade}
                boxStyle={[stacked ? styles.brutalGradeBoxStacked : styles.brutalGradeBox, filled && gr === 'again' && { borderWidth: 1.5, borderColor: g.a }]}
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
      </View>}
    </>
  );
}

const styles = StyleSheet.create({
  // alignSelf: the card centres its children, so without it the box shrinks to the badge and the answer wraps letter by letter.
  resultSection: {
    alignSelf: 'stretch',
    alignItems: 'center',
    marginTop: 16,
  },
  // Wide window: the answer box beside the question, the grade buttons under it.
  beside: { marginTop: 0 },
  under: { marginTop: 16 },
  // No room (useRetypeRowScroll): first a smaller gap above the grade buttons (with it the card always gets shorter, a word
  // without a picture too, and is measured again), then everything closer.
  closerGrades: { marginTop: 16 },
  compactGrades: { marginTop: 10 },
  compactBox: { paddingVertical: 8, gap: 2 },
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
