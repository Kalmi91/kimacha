import { Pressable, View, type StyleProp, type TextStyle, type ViewProps, type ViewStyle } from 'react-native';
import { Text, type KTextProps } from '@/components/KText';

import { BrutalBackButton, BrutalBox, BrutalButton, ContinuousBar, Sticker, brutalInputStyle, softTitleStyle, type BrutalFill } from '@/components/grammar/Brutal';
import { useGrammarColors, type GrammarColors } from '@/lib/grammarColors';
import { t } from '@/lib/i18n';

// The themed primitives: they choose between the brutalist and the classic look themselves, so a
// screen renders once and never asks `g.brutal`. Where the two looks are different elements (a back
// box vs a plain arrow) the primitive owns that fork, once, instead of every screen repeating it.

const TITLE_BRUTAL: TextStyle = { textTransform: 'uppercase', fontWeight: '500' };

// A title / heading: uppercase, weight 500 on the brutalist palette, the caller's style otherwise.
export function TitleText({ style, ...rest }: KTextProps) {
  const g = useGrammarColors();
  return <Text {...rest} style={[style, g.brutal && TITLE_BRUTAL, softTitleStyle(g)]} />;
}

// The input field style: the brutalist field (ink border, corner 0, paper), nothing on the classic palette.
export function themedInputStyle(g: GrammarColors): TextStyle | null {
  return g.brutal ? brutalInputStyle(g) : null;
}

const EDGE_BRUTAL: ViewStyle = { borderRadius: 0, borderWidth: 2 };

// The square 2 px edge of the small chips / option cards on the brutalist palette, nothing on classic.
export function themedEdgeStyle(g: GrammarColors): ViewStyle | null {
  if (g.soft) return { borderRadius: g.soft.radius, borderWidth: 1 };
  return g.brutal ? EDGE_BRUTAL : null;
}

// The bottom sheet card: square top corners, a 2.5 px ink top edge on the brutalist palette.
export function themedSheetStyle(g: GrammarColors): ViewStyle | null {
  if (g.soft) return { borderTopLeftRadius: g.soft.radius < 8 ? 0 : 20, borderTopRightRadius: g.soft.radius < 8 ? 0 : 20, borderTopWidth: 1, borderColor: g.border };
  return g.brutal ? { borderTopLeftRadius: 0, borderTopRightRadius: 0, borderTopWidth: 2.5, borderColor: g.ink } : null;
}

// The square 2 px ink edge (small boxes, table cells, tabs, POS chip) on the brutalist palette, nothing on classic.
export function themedInkEdgeStyle(g: GrammarColors): ViewStyle | null {
  if (g.soft) return { borderRadius: g.soft.radius, borderWidth: 1, borderColor: g.border };
  return g.brutal ? { borderRadius: 0, borderWidth: 2, borderColor: g.ink } : null;
}

const LINK_BRUTAL: TextStyle = { fontWeight: '500', textDecorationLine: 'underline' };

// A text link: weight 500 and underlined on the brutalist palette, the caller's style otherwise.
export function themedLinkStyle(g: GrammarColors): TextStyle | null {
  return g.brutal ? LINK_BRUTAL : null;
}

// The accent text colour (links, titles): ink on the brutalist palette, the classic accent otherwise.
export function accentColor(g: GrammarColors, classic: string): string {
  return g.brutal ? g.ink : classic;
}

// The back arrow of an in-screen header row: a small BrutalBox on the brutalist palette, the plain
// arrow text on classic. `wrapStyle`: a layout View around the brutalist box (none if omitted);
// `pressStyle`: the classic Pressable's style; `arrowStyle`: the classic arrow text (size, colour).
// The testID goes on the brutalist box only (classic has none).
export function BackButton({
  onPress,
  testID,
  wrapStyle,
  pressStyle,
  arrowStyle,
}: {
  onPress: () => void;
  testID?: string;
  wrapStyle?: StyleProp<ViewStyle>;
  pressStyle?: StyleProp<ViewStyle>;
  arrowStyle?: StyleProp<TextStyle>;
}) {
  const g = useGrammarColors();
  if (g.brutal) {
    const box = <BrutalBackButton testID={testID} onPress={onPress} />;
    return wrapStyle ? <View style={wrapStyle}>{box}</View> : box;
  }
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={t().a11y.back} onPress={onPress} hitSlop={12} style={pressStyle}>
      <Text style={arrowStyle}>←</Text>
    </Pressable>
  );
}

const CLOSE_BOX: ViewStyle = { width: 34, height: 34, alignItems: 'center', justifyContent: 'center' };
const CLOSE_GLYPH: TextStyle = { fontSize: 16, fontWeight: '500' };

// The ✕ that leaves a round (the sibling of BackButton, which is for pages): a BrutalBox on the brutalist
// palette, a plain glyph on classic. Props as BackButton, `label` overrides the accessibility label.
// The testID goes on both looks.
export function CloseButton({
  onPress,
  testID,
  label,
  wrapStyle,
  pressStyle,
  arrowStyle,
}: {
  onPress: () => void;
  testID?: string;
  label?: string;
  wrapStyle?: StyleProp<ViewStyle>;
  pressStyle?: StyleProp<ViewStyle>;
  arrowStyle?: StyleProp<TextStyle>;
}) {
  const g = useGrammarColors();
  const a11y = label ?? t().a11y.close;
  if (g.brutal) {
    const box = (
      <BrutalBox testID={testID} accessibilityLabel={a11y} onPress={onPress} offset={2} boxStyle={CLOSE_BOX}>
        <Text style={[CLOSE_GLYPH, { color: g.ink }]}>✕</Text>
      </BrutalBox>
    );
    return wrapStyle ? <View style={wrapStyle}>{box}</View> : box;
  }
  return (
    <Pressable testID={testID} accessibilityRole="button" accessibilityLabel={a11y} onPress={onPress} hitSlop={12} style={pressStyle}>
      <Text style={[{ color: g.ink }, arrowStyle]}>✕</Text>
    </Pressable>
  );
}

// The main push button: a BrutalButton on the brutalist palette, a plain Pressable with the caller's
// classic look otherwise. `testID` goes on both, `brutalTestID` on the brutalist button only;
// `classicRole` null = the classic Pressable has no accessibilityRole (as before).
export function ActionButton({
  label,
  onPress,
  fill,
  disabled,
  testID,
  accessibilityLabel,
  brutalTestID,
  brutalStyle,
  brutalBoxStyle,
  classicStyle,
  classicTextStyle,
  classicRole = 'button',
}: {
  label: string;
  onPress: () => void;
  fill?: BrutalFill;
  disabled?: boolean;
  testID?: string;
  accessibilityLabel?: string;
  brutalTestID?: string;
  brutalStyle?: StyleProp<ViewStyle>;
  brutalBoxStyle?: StyleProp<ViewStyle>;
  classicStyle?: StyleProp<ViewStyle>;
  classicTextStyle?: StyleProp<TextStyle>;
  classicRole?: 'button' | null;
}) {
  const g = useGrammarColors();
  if (g.brutal) return <BrutalButton testID={testID ?? brutalTestID} accessibilityLabel={accessibilityLabel} label={label} onPress={onPress} fill={fill} disabled={disabled} style={brutalStyle} boxStyle={brutalBoxStyle} />;
  return (
    <Pressable testID={testID} accessibilityRole={classicRole ?? undefined} accessibilityLabel={accessibilityLabel} disabled={disabled} style={classicStyle} onPress={onPress}>
      <Text style={classicTextStyle}>{label}</Text>
    </Pressable>
  );
}

// The app's one progress bar: a single track whose fill grows with every step (never blocks). ContinuousBar on the
// brutalist palette, a track + fill on classic. `testID` goes on the brutalist track; `trackProps` / `fillProps`
// carry the classic track's / the fill's own testID and accessibility props (default fill testID: `<testID>-fill`);
// `fillWidth` overrides the fill's width in percent (default `pct`). The height is the same on every screen.
const CLASSIC_BAR: ViewStyle = { height: 8, borderRadius: 4, overflow: 'hidden' };
export function ProgressBar({
  pct,
  testID,
  brutalStyle,
  trackStyle,
  trackColor,
  fillStyle,
  fillColor,
  fillWidth,
  trackProps,
  fillProps,
  brutalTone,
}: {
  pct: number;
  testID?: string;
  brutalStyle?: StyleProp<ViewStyle>;
  trackStyle?: StyleProp<ViewStyle>;
  trackColor: string;
  fillStyle?: StyleProp<ViewStyle>;
  fillColor: string;
  fillWidth?: number;
  trackProps?: ViewProps;
  fillProps?: ViewProps;
  /** One plain fill colour instead of the theme's own fill. */
  brutalTone?: string;
}) {
  const g = useGrammarColors();
  const fillTestID = fillProps?.testID ?? (testID ? `${testID}-fill` : undefined);
  if (g.brutal) return <ContinuousBar testID={testID} pct={fillWidth ?? pct} style={brutalStyle} fillTestID={fillTestID} tone={brutalTone} />;
  return (
    <View {...trackProps} style={[trackStyle, CLASSIC_BAR, { backgroundColor: trackColor }]}>
      <View {...fillProps} testID={fillTestID} style={[fillStyle, { backgroundColor: fillColor, width: `${fillWidth ?? pct}%` }]} />
    </View>
  );
}

// A small label badge (level, progress): a rotated Sticker on the brutalist palette, the caller's
// classic chip (a View + Text) otherwise. `testID` goes on both looks.
export function Badge({
  label,
  rotate,
  testID,
  brutalTextStyle,
  classicStyle,
  classicTextStyle,
}: {
  label: string;
  rotate: number;
  testID?: string;
  brutalTextStyle?: StyleProp<TextStyle>;
  classicStyle?: StyleProp<ViewStyle>;
  classicTextStyle?: StyleProp<TextStyle>;
}) {
  const g = useGrammarColors();
  if (g.brutal) return <Sticker testID={testID} label={label} fill="a" rotate={rotate} textStyle={brutalTextStyle} />;
  return (
    <View testID={testID} style={classicStyle}>
      <Text style={classicTextStyle}>{label}</Text>
    </View>
  );
}
