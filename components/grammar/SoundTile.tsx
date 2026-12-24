import { Pressable, StyleSheet, View } from 'react-native';

import { Text } from '@/components/KText';
import { themedInkEdgeStyle } from '@/components/grammar/Themed';
import Colors from '@/constants/Colors';
import { fontSize, fontWeight, radius, spacing, tapTarget } from '@/constants/Theme';
import { useGrammarColors } from '@/lib/grammarColors';
import { useTheme } from '@/lib/ThemeContext';

interface Props {
  letter: string;
  /** Shown above the letter as /ipa/. */
  ipa?: string;
  selected?: boolean;
  /** Keeps its place but is empty: a letter already used, or a slot still to fill. */
  empty?: boolean;
  onPress: () => void;
  testID: string;
}

// One letter of the letter-sound lesson (LetterSounds.tsx), with its sound written above it.
export default function SoundTile({ letter, ipa, selected = false, empty = false, onPress, testID }: Props) {
  const { theme } = useTheme();
  const colors = Colors[theme];
  const g = useGrammarColors();
  return (
    <View style={styles.column}>
      {ipa ? <Text style={[styles.ipa, { color: colors.textMuted }]}>{`/${ipa}/`}</Text> : null}
      <Pressable
        testID={testID}
        accessibilityRole="button"
        accessibilityLabel={empty ? '…' : letter}
        accessibilityState={{ selected, disabled: empty }}
        disabled={empty}
        onPress={onPress}
        style={[styles.tile, { backgroundColor: selected ? g.a : colors.card, borderColor: colors.tabIconDefault + '55' }, themedInkEdgeStyle(g), empty ? styles.empty : null]}
      >
        <Text style={[styles.letter, { color: selected ? g.onA : colors.text }]}>{empty ? ' ' : letter}</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  column: { alignItems: 'center', gap: spacing.xs },
  ipa: { fontSize: fontSize.md },
  tile: { minWidth: tapTarget + spacing.md, minHeight: tapTarget + spacing.sm, paddingHorizontal: spacing.sm, alignItems: 'center', justifyContent: 'center', borderRadius: radius.md, borderWidth: 1 },
  letter: { fontSize: fontSize.xl, fontWeight: fontWeight.bold },
  empty: { opacity: 0.4 },
});
