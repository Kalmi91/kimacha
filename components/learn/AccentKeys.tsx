import { Platform, Pressable, View, StyleSheet } from 'react-native';
import { Text } from '@/components/KText';
import { BrutalBox } from '@/components/grammar/Brutal';
import type { GrammarColors } from '@/lib/grammarColors';
import { fontSize, spacing, radius, tapTarget, type ThemeColors } from '@/constants/Theme';

// One row of accent keys above the answer field. On web a mouse down on a key must not take the focus from the field.
const keepFocus = Platform.OS === 'web' ? { onMouseDown: (e: { preventDefault: () => void }) => e.preventDefault() } : {};

export default function AccentKeys({ keys, onKey, colors, g }: {
  keys: readonly string[];
  onKey: (ch: string) => void;
  colors: ThemeColors;
  g: GrammarColors;
}) {
  return (
    <View testID="accent-keys" style={styles.row} {...keepFocus}>
      {keys.map((ch, i) => g.brutal ? (
        <BrutalBox
          key={ch}
          testID={`accent-key-${i}`}
          fill="paper"
          offset={2}
          onPress={() => onKey(ch)}
          style={styles.key}
          boxStyle={styles.brutalKey}
          accessibilityLabel={ch}
        >
          <Text style={[styles.text, { color: g.ink }]}>{ch}</Text>
        </BrutalBox>
      ) : (
        <Pressable
          key={ch}
          testID={`accent-key-${i}`}
          accessibilityRole="button"
          accessibilityLabel={ch}
          onPress={() => onKey(ch)}
          style={[styles.key, styles.classicKey, { backgroundColor: colors.background }]}
        >
          <Text style={[styles.text, { color: colors.text }]}>{ch}</Text>
        </Pressable>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', gap: spacing.xs, marginBottom: spacing.sm, width: '100%' },
  key: { flex: 1, minHeight: tapTarget },
  classicKey: { borderRadius: radius.sm, alignItems: 'center', justifyContent: 'center' },
  brutalKey: { minHeight: tapTarget, alignItems: 'center', justifyContent: 'center' },
  text: { fontSize: fontSize.md, fontWeight: '600' },
});
