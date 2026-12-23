import { Pressable, StyleSheet, View } from 'react-native';
import { Text } from '@/components/KText';
import { themedEdgeStyle } from '@/components/grammar/Themed';
import Colors from '@/constants/Colors';
import { fontSize, fontWeight, radius, spacing, tapTarget } from '@/constants/Theme';
import { useGrammarColors } from '@/lib/grammarColors';
import { t } from '@/lib/i18n';
import { RATES } from '@/lib/speech/listening';
import { useTheme } from '@/lib/ThemeContext';

// The speed of a story as one button per speed (every look but the four new ones, which have SpeedBar).
export default function RateChips({ value, onChoose }: { value: number; onChoose: (rate: number) => void }) {
  const { theme } = useTheme();
  const colors = Colors[theme];
  const g = useGrammarColors();
  const sx = t().speechTab;
  return (
    <View style={styles.rates}>
      {RATES.map((r) => {
        const on = r === value;
        return (
          <Pressable
            key={r}
            testID={`speech-listen-rate-${r}`}
            accessibilityRole="button"
            accessibilityLabel={sx.speedA11y(`${r}x`)}
            accessibilityState={{ selected: on }}
            onPress={() => onChoose(r)}
            style={[styles.rate, themedEdgeStyle(g), { backgroundColor: on ? colors.tint : colors.card, borderColor: on ? colors.tint : colors.border }]}
          >
            <Text style={[styles.chipText, { color: on ? colors.onTint : colors.text }]}>{`${r}x`}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  rates: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  rate: {
    minHeight: tapTarget,
    minWidth: tapTarget,
    borderRadius: radius.full,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: spacing.md,
  },
  chipText: { fontSize: fontSize.md, fontWeight: fontWeight.semibold },
});
