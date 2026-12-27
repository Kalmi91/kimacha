import type { ReactNode } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { Text } from '@/components/KText';

import Colors from '@/constants/Colors';
import { fontSize, fontWeight, lineHeight, radius, spacing, tapTarget } from '@/constants/Theme';
import { FAB_CLEARANCE } from '@/components/learn/DockedAction';
import { Card } from '@/components/grammar/Brutal';
import OptionTile from '@/components/OptionTile';
import { themedEdgeStyle } from '@/components/grammar/Themed';
import { useGrammarColors } from '@/lib/grammarColors';
import { t } from '@/lib/i18n';
import { useTheme } from '@/lib/ThemeContext';

// the multiple-choice question of the placement test. A tap answers immediately, there is no
// feedback (the test does not teach, and its length depends on the answers); "I don't know"
// counts as a mistake but is not penalised separately.
type Props = {
  /** The short caption above the question (the task for grammar, empty for a word). */
  heading?: string;
  /** The question or the gap sentence. */
  text: string;
  options: string[];
  correctIndex: number;
  onDone: (correct: boolean) => void;
  /** Optional content under the "I don't know" tile. */
  footer?: ReactNode;
};

export default function PlacementQuestionCard({ heading, text, options, correctIndex, onDone, footer }: Props) {
  const { theme } = useTheme();
  const colors = Colors[theme];
  const g = useGrammarColors();
  const s = t();

  return (
    <ScrollView contentContainerStyle={styles.scroll}>
      <Card classicStyle={styles.card} boxStyle={styles.brutalCard}>
        {heading ? <Text style={[styles.heading, { color: colors.textMuted }]}>{heading}</Text> : null}
        <Text testID="placement-text" style={[styles.text, { color: colors.text }]}>{text}</Text>
      </Card>
      <View style={styles.options}>
        {options.map((option, i) => (
          <OptionTile key={`${i}-${option}`} testID={`placement-option-${i}`} label={option} onPress={() => onDone(i === correctIndex)} />
        ))}
        <Pressable
          testID="placement-dont-know"
          accessibilityRole="button"
          onPress={() => onDone(false)}
          style={[styles.option, themedEdgeStyle(g), { backgroundColor: colors.card, borderColor: colors.border }]}
        >
          <Text style={[styles.optionText, { color: colors.textMuted }]}>{s.placement.dontKnow}</Text>
        </Pressable>
      </View>
      {footer}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  scroll: { padding: spacing.lg, paddingBottom: FAB_CLEARANCE, gap: spacing.md },
  card: { borderRadius: radius.lg, padding: spacing.lg, gap: spacing.md },
  brutalCard: { padding: spacing.lg, gap: spacing.md },
  heading: { fontSize: fontSize.sm, textAlign: 'center' },
  text: { fontSize: fontSize.lg, fontWeight: fontWeight.semibold, textAlign: 'center', lineHeight: lineHeight.lg },
  options: { gap: spacing.sm },
  option: {
    minHeight: tapTarget,
    borderRadius: radius.md,
    borderWidth: 1,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
    justifyContent: 'center',
  },
  optionText: { fontSize: fontSize.md, fontWeight: fontWeight.semibold },
});
