import { Pressable, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { Text } from '@/components/KText';
import { themedEdgeStyle } from '@/components/grammar/Themed';
import Colors from '@/constants/Colors';
import { fontSize, fontWeight, radius, spacing, tapTarget } from '@/constants/Theme';
import { PCIC_LEVELS, type PcicLevel } from '@/data/pcic';
import { useGrammarColors } from '@/lib/grammarColors';
import { t } from '@/lib/i18n';
import { useTheme } from '@/lib/ThemeContext';

// The level row of the Speak and the Listening tab; both remember the same level.
export default function LevelRow({ level, onLevel, style }: { level: PcicLevel; onLevel: (level: PcicLevel) => void; style?: StyleProp<ViewStyle> }) {
  const { theme } = useTheme();
  const colors = Colors[theme];
  const g = useGrammarColors();
  const sx = t().speechTab;
  return (
    <View testID="speech-levels" accessibilityLabel={sx.levelPickerLabel} style={[styles.levels, style]}>
      {PCIC_LEVELS.map((l) => {
        const selected = l === level;
        return (
          <Pressable
            key={l}
            testID={`speech-level-${l}`}
            accessibilityRole="button"
            accessibilityLabel={sx.levelOptionA11y(l)}
            accessibilityState={{ selected }}
            onPress={() => onLevel(l)}
            style={[
              styles.chip,
              themedEdgeStyle(g),
              { backgroundColor: selected ? colors.tint : colors.card, borderColor: selected ? colors.tint : colors.border },
            ]}
          >
            <Text style={[styles.chipText, { color: selected ? colors.onTint : colors.text }]}>{l}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  levels: { flexDirection: 'row', gap: spacing.sm },
  chip: { flex: 1, minHeight: tapTarget, borderRadius: radius.full, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  chipText: { fontSize: fontSize.md, fontWeight: fontWeight.semibold },
});
