import { Pressable, StyleSheet } from 'react-native';

import { Text } from '@/components/KText';
import { themedInkEdgeStyle } from '@/components/grammar/Themed';
import Colors from '@/constants/Colors';
import { fontSize, fontWeight, radius, spacing, tapTarget } from '@/constants/Theme';
import type { LetterState } from '@/lib/grammar/sounds';
import { useGrammarColors } from '@/lib/grammarColors';
import { t } from '@/lib/i18n';
import { mixColor } from '@/lib/mixColor';
import { useTheme } from '@/lib/ThemeContext';

const TINT = 0.2; // the share of a state's colour behind the letter, the rest is the tile's own
export const STATE_MARK: Record<LetterState, string> = { known: '✓', mixed: '≈', new: '' };

/** The colour of what the learner knows of a letter; a new letter has none. */
export function useStateColor(): (state: LetterState) => string | undefined {
  const colors = Colors[useTheme().theme];
  return (state) => ({ known: colors.success, mixed: colors.warning, new: undefined })[state];
}

interface Props {
  letter: string;
  /** What a screen reader says for it, when that is not the letter. */
  name?: string;
  onPress: () => void;
  testID: string;
  selected?: boolean;
  /** Keeps its place but is empty: a letter already used, or a slot still to fill. */
  empty?: boolean;
  /** What the learner knows of it: its colour and mark on the board. */
  state?: LetterState;
  /** Shares the row's width with the other tiles instead of being as wide as its letter. */
  fill?: boolean;
  small?: boolean;
}

// One letter (or syllable) of the sound lessons.
export default function SoundTile({ letter, name = letter, onPress, testID, selected = false, empty = false, state = 'new', fill = false, small = false }: Props) {
  const colors = Colors[useTheme().theme];
  const g = useGrammarColors();
  const stateColor = useStateColor()(state);
  const s = t().grammar;
  const label = { known: `${name}, ${s.soundsKnown}`, mixed: `${name}, ${s.soundsMixed}`, new: name }[state];
  return (
    <Pressable
      testID={testID}
      accessibilityRole="button"
      accessibilityLabel={empty ? '…' : label}
      accessibilityState={{ selected, disabled: empty }}
      disabled={empty}
      onPress={onPress}
      style={[
        styles.tile,
        fill ? styles.fill : styles.wide,
        { backgroundColor: selected ? g.a : colors.card, borderColor: colors.tabIconDefault + '55' },
        themedInkEdgeStyle(g),
        stateColor && !selected ? { backgroundColor: mixColor(stateColor, colors.card, TINT), borderColor: stateColor } : null,
        empty ? styles.empty : null,
      ]}
    >
      <Text style={[small ? styles.small : styles.letter, { color: selected ? g.onA : colors.text }]}>{empty ? ' ' : letter}</Text>
      {stateColor && !selected ? <Text style={[styles.mark, { color: stateColor }]}>{STATE_MARK[state]}</Text> : null}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  tile: { alignItems: 'center', justifyContent: 'center', borderRadius: radius.md, borderWidth: 1 },
  wide: { minWidth: tapTarget + spacing.lg, minHeight: tapTarget + spacing.md, paddingHorizontal: spacing.md },
  fill: { flex: 1, minHeight: tapTarget + spacing.sm },
  letter: { fontSize: fontSize.xl, fontWeight: fontWeight.bold },
  small: { fontSize: fontSize.lg, fontWeight: fontWeight.bold },
  mark: { position: 'absolute', top: 0, right: 3, fontSize: fontSize.xs },
  empty: { opacity: 0.4 },
});
