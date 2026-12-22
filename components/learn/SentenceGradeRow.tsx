import { Pressable, StyleSheet, View } from 'react-native';
import { Text } from '@/components/KText';

import Colors from '@/constants/Colors';
import { t } from '@/lib/i18n';
import { useGrammarColors } from '@/lib/grammarColors';
import { BrutalBox, actionTextColor, useButtonVariant } from '@/components/grammar/Brutal';
import { legibleOn } from '@/constants/Skins';
import { useSkin } from '@/lib/useSkin';

// the word card's "Didn't know" / "Knew it" override button row after Check
// (PcicRevealedAnswer.tsx), on the sentence cards too, with the same look. The sentence card
// does not write SRS, so there is no interval preview here: a tap changes the displayed
// grade (badge, border, Next colour), and Next then passes this on.
const GRADES = ['again', 'good'] as const;

export default function SentenceGradeRow({
  colors,
  result,
  onOverride,
}: {
  colors: (typeof Colors)['light'];
  // The grade displayed now: the pre-selected button is this one.
  result: 'correct' | 'wrong';
  onOverride: (correct: boolean) => void;
}) {
  const s = t();
  const g = useGrammarColors();
  const variant = useButtonVariant();
  const stacked = variant === 'stacked';
  const { look } = useSkin().skin;

  return (
    <View testID="sentence-grades" style={[styles.gradesRow, g.brutal && stacked && styles.gradesStacked]}>
      {GRADES.map((gr) => {
        const isPre = (result === 'correct') === (gr === 'good');
        if (g.brutal) {
          // One line and Sweet: "Knew it" is the filled button, the other one white with a frame (red reads as wrong).
          const filled = look === 'line' || look === 'sweet' || look === 'radio';
          const fill = !filled ? (gr === 'good' ? 'b' : 'a') : gr === 'good' ? 'a' : 'paper';
          const labelColor = actionTextColor(g, fill, variant);
          return (
            <BrutalBox
              key={gr}
              testID={`sentence-grade-${gr}`}
              fill={fill}
              offset={2}
              action
              style={stacked ? styles.brutalGradeStacked : styles.brutalGrade}
              boxStyle={[stacked ? styles.brutalGradeBoxStacked : styles.brutalGradeBox, filled && gr === 'again' && { borderWidth: 1.5, borderColor: g.a }]}
              onPress={() => onOverride(gr === 'good')}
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
            </BrutalBox>
          );
        }
        return (
          <Pressable
            key={gr}
            testID={`sentence-grade-${gr}`}
            style={({ pressed }) => [
              styles.gradeBtn,
              {
                backgroundColor: legibleOn(pressed ? (gr === 'good' ? colors.successFill : '#EF4444') : gr === 'good' ? '#38BDF8' : '#1D4ED8', '#FFFFFF'),
                borderColor: pressed ? (gr === 'good' ? colors.successFill : '#EF4444') : isPre ? colors.text : 'transparent',
                borderWidth: isPre ? 3 : 1,
              },
            ]}
            onPress={() => onOverride(gr === 'good')}
          >
            <Text style={styles.gradeLabel}>{s.pcic[gr]}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  gradesRow: {
    flexDirection: 'row',
    alignSelf: 'stretch',
    gap: 8,
  },
  brutalGrade: { flex: 1 },
  brutalGradeBox: { flex: 1, paddingVertical: 8, alignItems: 'center', justifyContent: 'center' },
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
});
