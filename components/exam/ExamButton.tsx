import { Pressable, StyleSheet } from 'react-native';
import { Text } from '@/components/KText';

import Colors from '@/constants/Colors';
import { fontSize, fontWeight, radius, spacing, tapTarget } from '@/constants/Theme';
import { BrutalButton } from '@/components/grammar/Brutal';
import { useGrammarColors } from '@/lib/grammarColors';
import { useTheme } from '@/lib/ThemeContext';
import { useSkin } from '@/lib/useSkin';

// the button of the exam screens. On the classic palette the primary (tint + onTint) or
// secondary (card + border + text) button as designed, on the brutalist palette the existing
// BrutalButton.
type Props = {
  label: string;
  onPress: () => void;
  disabled?: boolean;
  secondary?: boolean;
  // on the brutalist palette the primary button gets the accent fill instead of ink (the table deck, FB722)
  accent?: boolean;
  testID?: string;
};

export default function ExamButton({ label, onPress, disabled, secondary, accent, testID }: Props) {
  const { theme } = useTheme();
  const colors = Colors[theme];
  const g = useGrammarColors();
  // the main button of a look is its own colour on every other screen, so here too, never the ink
  const { look } = useSkin().skin;
  if (g.brutal) {
    return <BrutalButton testID={testID} label={label} onPress={onPress} disabled={disabled} fill={secondary ? 'paper' : accent || look ? 'a' : 'ink'} style={styles.stretch} />;
  }
  return (
    <Pressable
      testID={testID}
      accessibilityRole="button"
      disabled={disabled}
      onPress={onPress}
      style={[
        styles.button,
        secondary ? { backgroundColor: colors.card, borderColor: colors.border, borderWidth: 1 } : { backgroundColor: colors.tint },
        disabled && styles.disabled,
      ]}
    >
      <Text style={[styles.label, { color: secondary ? colors.text : colors.onTint }]}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  stretch: { alignSelf: 'stretch' },
  button: {
    minHeight: tapTarget,
    borderRadius: radius.md,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
    alignItems: 'center',
    justifyContent: 'center',
    alignSelf: 'stretch',
  },
  label: { fontSize: fontSize.md, fontWeight: fontWeight.semibold },
  disabled: { opacity: 0.4 },
});
