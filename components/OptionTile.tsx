import type { ReactNode } from 'react';
import { Pressable, StyleSheet, View, type StyleProp, type TextStyle, type ViewStyle } from 'react-native';
import { Text } from '@/components/KText';

import Colors from '@/constants/Colors';
import { legibleOn } from '@/constants/Skins';
import { fontSize, fontWeight, lineHeight, radius, spacing, tapTarget } from '@/constants/Theme';
import { BrutalBox, textOnFill, type BrutalFill } from '@/components/grammar/Brutal';
import { themedEdgeStyle } from '@/components/grammar/Themed';
import { useRightFill } from '@/components/rightFill';
import { useGrammarColors } from '@/lib/grammarColors';
import { useTheme } from '@/lib/ThemeContext';
import { useSkin } from '@/lib/useSkin';

// The one answer-option tile of every round and exam: brutal skin = a BrutalBox (square), classic and Night = a
// Pressable with the skin's edge. `right` shows a check mark and `wrong` a cross in front of the label, so the state
// is never colour only. `missed` = the right option after a wrong pick: only framed in green (Kálmán 2027-01-01), so the
// full fill always means "you got it". The mock exam only ever passes `idle` / `selected` (no feedback before the exam is finished).
export type OptionTileState = 'idle' | 'selected' | 'right' | 'missed' | 'wrong';

/** The state of an option once the question is answered (`right`: this is the good one, `picked`: the learner chose it). */
export function answerState(answered: boolean, right: boolean, picked: boolean): OptionTileState {
  if (!answered) return 'idle';
  if (right) return picked ? 'right' : 'missed';
  return picked ? 'wrong' : 'idle';
}

type Props = {
  label: string;
  onPress: () => void;
  testID?: string;
  state?: OptionTileState;
  disabled?: boolean;
  /** A / B / C in front of the label (mock exam). */
  letter?: string;
  /** A second line under the label. */
  hint?: string;
  hintTestID?: string;
  /** Drawn under the label (the flags of a country the option holds for). */
  after?: ReactNode;
  accessibilityLabel?: string;
  style?: StyleProp<ViewStyle>;
  textStyle?: StyleProp<TextStyle>;
};

const FRAME = 2;
const BRUTAL_FILL: Record<OptionTileState, BrutalFill> = { idle: 'paper', selected: 'a', right: 'paper', missed: 'paper', wrong: 'ink' };

export default function OptionTile({
  label,
  onPress,
  testID,
  state = 'idle',
  disabled,
  letter,
  hint,
  hintTestID,
  after,
  accessibilityLabel,
  style,
  textStyle,
}: Props) {
  const { theme } = useTheme();
  const colors = Colors[theme];
  const g = useGrammarColors();
  const { shape } = useSkin().skin;
  // The four looks: the right tile wears the fill and text colour of the "Correct" label.
  const rightFill = useRightFill();
  const right = state === 'right' ? rightFill : null;
  const mark = state === 'right' || state === 'missed' ? '✓ ' : state === 'wrong' ? '✗ ' : '';
  const accessibilityState = { selected: state === 'selected' || state === 'wrong', disabled: !!disabled };

  let ink: string;
  let hintInk: string;
  let letterInk: string;
  let fill: string;
  let border: string;
  if (g.brutal && !g.soft) {
    const bf = BRUTAL_FILL[state];
    ink = state === 'right' ? legibleOn(colors.text, colors.successFill) : textOnFill(g, bf);
    hintInk = state === 'idle' || state === 'missed' ? g.mu : ink;
    letterInk = ink;
    fill = '';
    border = '';
  } else if (state === 'selected') {
    fill = border = colors.tint;
    ink = hintInk = letterInk = colors.onTint;
  } else if (state === 'right') {
    fill = border = colors.successFill;
    ink = hintInk = letterInk = right ? right.ink : legibleOn(colors.text, colors.successFill);
  } else if (state === 'wrong') {
    fill = border = colors.danger;
    ink = hintInk = letterInk = colors.onTint;
  } else {
    fill = colors.card;
    border = colors.border;
    ink = colors.text;
    hintInk = letterInk = colors.textMuted;
  }

  // The frame is thicker than the tile's own edge: the padding gives the difference back, so nothing moves.
  const brutalBox = g.brutal && !g.soft;
  const edge = brutalBox ? shape.borderWidth : 1;
  const frame: ViewStyle | null =
    state === 'missed'
      ? {
          borderWidth: Math.max(FRAME, edge),
          borderStyle: 'solid',
          borderColor: colors.successText,
          ...(brutalBox && shape.bevel ? { borderTopColor: colors.successText, borderLeftColor: colors.successText, borderBottomColor: colors.successText, borderRightColor: colors.successText } : null),
          paddingHorizontal: spacing.lg - Math.max(0, FRAME - edge),
          paddingVertical: spacing.md - Math.max(0, FRAME - edge),
        }
      : null;

  const content = (
    <>
      {letter ? <Text style={[styles.letter, { color: letterInk }]}>{letter}</Text> : null}
      <View style={styles.body}>
        <Text style={[styles.text, { color: ink }, textStyle]}>
          {state === 'missed' ? <Text style={{ color: colors.successText }}>{mark}</Text> : mark}
          {label}
        </Text>
        {after}
        {hint ? (
          <Text testID={hintTestID} style={[styles.hint, { color: hintInk }]}>
            {hint}
          </Text>
        ) : null}
      </View>
    </>
  );

  if (brutalBox) {
    return (
      <BrutalBox
        testID={testID}
        fill={BRUTAL_FILL[state]}
        style={style}
        boxStyle={[styles.tile, styles.fillShell, state === 'right' ? { backgroundColor: colors.successFill } : null, frame]}
        onPress={onPress}
        disabled={disabled}
        accessibilityLabel={accessibilityLabel}
        accessibilityState={accessibilityState}
      >
        {content}
      </BrutalBox>
    );
  }
  return (
    <Pressable
      testID={testID}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      accessibilityState={accessibilityState}
      disabled={disabled}
      onPress={onPress}
      style={[styles.tile, styles.edge, themedEdgeStyle(g), { backgroundColor: fill, borderColor: border }, right?.style, frame, style]}
    >
      {right?.gradient}
      {content}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  tile: {
    minHeight: tapTarget,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
  },
  edge: { borderRadius: radius.md, borderWidth: 1 },
  // beside a taller tile the box fills its shell, else the shadow shows as a dark block under it
  fillShell: { flexGrow: 1 },
  body: { flex: 1, justifyContent: 'center' },
  letter: { fontSize: fontSize.md, fontWeight: fontWeight.bold, width: spacing.lg },
  text: { fontSize: fontSize.md, fontWeight: fontWeight.semibold, lineHeight: lineHeight.md },
  hint: { fontSize: fontSize.sm, marginTop: spacing.xs },
});
