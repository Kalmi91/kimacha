import { StyleSheet, View, Pressable, useWindowDimensions, type LayoutChangeEvent } from 'react-native';
import { Text } from '@/components/KText';

import Colors from '@/constants/Colors';
import { useGrammarColors } from '@/lib/grammarColors';
import { BrutalButton, type BrutalFill } from '@/components/grammar/Brutal';
import ExamButton from '@/components/exam/ExamButton';
import { useSkinDecor } from '@/components/skins';
import { legibleOn } from '@/constants/Skins';
import { t } from '@/lib/i18n';

type ColorScheme = (typeof Colors)['light'];

// Moved here from TypingCardScreen (1:1): the single Check/→ bar
// sitting on the keyboard's top edge. The `dockedAction`/`inlineCheckBtn` style values
// are unchanged, they just moved here so PCIC can use them too.
export const DOCK_RESERVE = 76;
// Under the 💬 (FeedbackModal) lifted above the bar, the bottom of the scroller needs this much room above the bar (dockH + dockLift):
// the button's bottom distance (styles.fab.bottom 24) + its height (styles.brutalFab.height 55) + a 12 px gap.
export const FAB_CLEARANCE = 24 + 55 + 12;

// The pair's width cap with its padding: as wide as the night new-word card (440).
const PAIR_MAX_WIDTH = 440;

export type DockedActionTone = 'check' | 'next';
type Tone = DockedActionTone;

const TONE_COLOR: Record<Tone, string> = {
  check: '#38BDF8',
  next: '#1D4ED8',
};

/** The default label of a tone: the words card's Check, and the plain Next. */
export function defaultActionLabel(tone: Tone): string {
  const s = t();
  return tone === 'next' ? `${s.card.next} →` : `✓ ${s.card.check}`;
}

export type DockActionButtonProps = {
  /** Default per tone (see defaultActionLabel). */
  label?: string;
  onPress: () => void;
  tone: Tone;
  /** The caller can override the tone's base colour with this (Learn passes its own logic here, which depends on whether the prediction came true). */
  color?: string;
  /** The button's id (default on the brutal skins: `learn-docked-action`). */
  testID?: string;
  disabled?: boolean;
  /** Brutal skins: overrides the tone's fill, e.g. the words card's Next follows the grade colour. */
  brutalFill?: BrutalFill;
};

// The one Check / Next button, shared by the docked bar (DockedAction) and the inline twin (InlineAction),
// so the two cannot drift. Moved here 1:1 from DockedAction (the `inlineCheckBtn` style values are unchanged).
export function DockActionButton({ label, onPress, tone, color, testID, disabled, brutalFill }: DockActionButtonProps) {
  const g = useGrammarColors();
  const checkFill = useSkinDecor().checkFill;
  const text = label ?? defaultActionLabel(tone);
  return g.brutal ? (
    // Check = ink fill, Next = the fill.
    <BrutalButton testID={testID ?? 'learn-docked-action'} label={text} fill={brutalFill ?? (tone === 'next' ? 'a' : checkFill ?? 'ink')} icon={tone === 'next' ? '→' : '✓'} disabled={disabled} onPress={onPress} />
  ) : (
    <Pressable
      testID={testID}
      disabled={disabled}
      style={[styles.inlineCheckBtn, { backgroundColor: legibleOn(color ?? TONE_COLOR[tone], '#FFFFFF') }, disabled && styles.disabled]}
      onPress={onPress}
    >
      <Text style={styles.inlineCheckText}>{text}</Text>
    </Pressable>
  );
}

type Props = {
  /** Default per tone (the words card's Check / the plain Next), see DockActionButton. */
  label?: string;
  onPress: () => void;
  tone: Tone;
  /** The caller can override the tone's base colour with this (Learn passes its own logic here, which depends on whether the prediction came true). */
  color?: string;
  bottom: number;
  colors: ColorScheme;
  /** The height actually drawn, so the caller can set the scroller's bottom padding and the 💬 bottomOffset. */
  onHeight?: (h: number) => void;
  /** The button's id (default: `learn-docked-action`); in the grammar drill it carries over the old inline button's id. */
  testID?: string;
  /** Disabled button (on the exam's typed card when the answer is empty). */
  disabled?: boolean;
  /** A quieter second button above the main one. */
  secondary?: { label: string; testID?: string; onPress: () => void };
  /** Brutal skins: overrides the tone's fill, e.g. the words card's Next follows the grade colour. */
  brutalFill?: BrutalFill;
  /** Night skin's new-word card (look E): the two buttons side by side, outlined accent + filled accent. */
  pair?: boolean;
};

// Look E's button pair: equal width side by side; long labels or a large system font put them under each other, never cut.
function ButtonPair({ label, onPress, testID, secondary }: Required<Pick<Props, 'label' | 'onPress' | 'secondary'>> & Pick<Props, 'testID'>) {
  const g = useGrammarColors();
  const { width, fontScale } = useWindowDimensions();
  // Room for the text in a half-width button (17 px bold is about 9 px a letter).
  const half = (Math.min(width, PAIR_MAX_WIDTH) - 40 - 12) / 2 - 20;
  const stacked = fontScale > 1.15 || Math.max(label.length, secondary.label.length) * 9 * fontScale > half;
  const button = (id: string | undefined, text: string, press: () => void, filled: boolean) => (
    <Pressable
      testID={id}
      accessibilityRole="button"
      onPress={press}
      style={[styles.pairBtn, stacked ? null : styles.pairHalf, { borderColor: g.a, backgroundColor: filled ? g.a : 'transparent' }]}
    >
      <Text style={[styles.pairText, { color: filled ? g.onA : g.a }]}>{text}</Text>
    </Pressable>
  );
  return (
    <View testID="learn-dock-pair" style={[styles.pair, { flexDirection: stacked ? 'column' : 'row' }]}>
      {button(secondary.testID, secondary.label, secondary.onPress, false)}
      {button(testID, label, onPress, true)}
    </View>
  );
}

export default function DockedAction({ label, onPress, tone, color, bottom, colors, onHeight, testID, disabled, secondary, brutalFill, pair }: Props) {
  return (
    <View
      testID="learn-dock"
      style={[styles.dockedAction, { bottom, backgroundColor: colors.background }]}
      onLayout={onHeight ? (e: LayoutChangeEvent) => onHeight(e.nativeEvent.layout.height) : undefined}
    >
      {pair && secondary ? (
        <ButtonPair label={label ?? defaultActionLabel(tone)} onPress={onPress} testID={testID} secondary={secondary} />
      ) : (
        <>
      {secondary ? (
        <View style={styles.secondaryGap}>
          <ExamButton testID={secondary.testID} secondary label={secondary.label} onPress={secondary.onPress} />
        </View>
      ) : null}
      <DockActionButton testID={testID} label={label} tone={tone} color={color} disabled={disabled} brutalFill={brutalFill} onPress={onPress} />
        </>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  dockedAction: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    paddingHorizontal: 20,
    paddingTop: 8,
    paddingBottom: 10,
  },
  inlineCheckBtn: {
    alignSelf: 'stretch',
    width: '100%',
    minHeight: 44,
    borderRadius: 14,
    paddingVertical: 12,
    paddingHorizontal: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
  disabled: { opacity: 0.4 },
  inlineCheckText: {
    color: '#fff',
    fontSize: 18,
    fontWeight: '700',
  },
  // Room between the quiet "I mistyped" and the main button (FB718).
  secondaryGap: { marginBottom: 12 },
  pair: { width: '100%', maxWidth: PAIR_MAX_WIDTH, alignSelf: 'center', gap: 12 },
  pairBtn: { minHeight: 56, borderWidth: 1, borderRadius: 14, paddingVertical: 12, paddingHorizontal: 10, alignItems: 'center', justifyContent: 'center' },
  pairHalf: { flex: 1 },
  pairText: { fontSize: 17, fontWeight: '600', textAlign: 'center' },
});
