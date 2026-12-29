import { Pressable, StyleSheet, View } from 'react-native';
import { Text } from '@/components/KText';

import Colors from '@/constants/Colors';
import { fontSize, fontWeight, radius, spacing, tapTarget } from '@/constants/Theme';
import { BrutalButton } from '@/components/grammar/Brutal';
import { useGrammarColors } from '@/lib/grammarColors';
import { t } from '@/lib/i18n';
import { useTheme } from '@/lib/ThemeContext';

// the placement-test button above the level rows, on the onboarding level step and on the level
// picker sheet too; the level rows stay directly selectable.
export default function PlacementEntry({ onPress }: { onPress: () => void }) {
  const { theme } = useTheme();
  const colors = Colors[theme];
  const g = useGrammarColors();
  if (g.brutal) {
    return (
      <View style={styles.wrap}>
        <BrutalButton testID="placement-entry" label={t().placement.entry} onPress={onPress} fill="a" style={styles.stretch} />
      </View>
    );
  }
  return (
    <View style={styles.wrap}>
      <Pressable
        testID="placement-entry"
        accessibilityRole="button"
        onPress={onPress}
        style={[styles.entry, { backgroundColor: colors.card, borderColor: colors.tint }]}
      >
        <Text style={[styles.label, { color: colors.tintText }]}>{t().placement.entry}</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { marginVertical: spacing.sm },
  stretch: { alignSelf: 'stretch' },
  entry: {
    minHeight: tapTarget,
    borderRadius: radius.md,
    borderWidth: 2,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
    alignItems: 'center',
    justifyContent: 'center',
    alignSelf: 'stretch',
  },
  label: { fontSize: fontSize.md, fontWeight: fontWeight.semibold, textAlign: 'center' },
});
