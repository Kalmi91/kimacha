// One tappable chip of a lesson card (the verbs of VerbChipsTable, the signal words of TapUsage): a button of at least 44 px,
// selected = filled with the skin's accent; wraps its row on a narrow screen.
import { Pressable, StyleSheet, View, type ViewStyle } from 'react-native';
import { Text } from '@/components/KText';

import Colors from '@/constants/Colors';
import { useTheme } from '@/lib/ThemeContext';
import { useGrammarColors } from '@/lib/grammarColors';
import { themedInkEdgeStyle } from '@/components/grammar/Themed';

export function LessonChip({ label, selected, onPress, testID }: { label: string; selected: boolean; onPress: () => void; testID?: string }) {
  const { theme } = useTheme();
  const colors = Colors[theme];
  const g = useGrammarColors();
  return (
    <Pressable
      testID={testID}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ selected }}
      onPress={onPress}
      style={[
        styles.chip,
        { backgroundColor: selected ? g.a : colors.card, borderColor: colors.tabIconDefault + '55' },
        themedInkEdgeStyle(g),
      ]}
    >
      <Text style={[styles.text, { color: selected ? g.onA : colors.text }]}>{label}</Text>
    </Pressable>
  );
}

export function ChipRow({ children, style }: { children: React.ReactNode; style?: ViewStyle }) {
  return <View style={[styles.row, style]}>{children}</View>;
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: { minHeight: 44, justifyContent: 'center', paddingVertical: 6, paddingHorizontal: 12, borderRadius: 12, borderWidth: StyleSheet.hairlineWidth },
  text: { fontSize: 15, fontWeight: '700' },
});
