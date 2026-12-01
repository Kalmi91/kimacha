import type { ReactNode } from 'react';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';

import { Text } from '@/components/KText';
import { BrutalBox } from '@/components/grammar/Brutal';
import ResultBadge from '@/components/ResultBadge';
import Colors from '@/constants/Colors';
import { useGrammarColors } from '@/lib/grammarColors';
import { t } from '@/lib/i18n';
import { useTheme } from '@/lib/ThemeContext';

// Brutal skin: a margin on the front box would push it down inside the shadow's wrapper, so the margins go to the wrapper.
// alignSelf too: the wrapper is the child of the caller's layout, so only there can it stretch the box in a centred card.
const MARGIN_KEYS = ['margin', 'marginTop', 'marginBottom', 'marginLeft', 'marginRight', 'marginVertical', 'marginHorizontal', 'marginStart', 'marginEnd', 'alignSelf'];
function splitMargin(style: StyleProp<ViewStyle>): { outer: ViewStyle; inner: ViewStyle } {
  const outer: Record<string, unknown> = {};
  const inner: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(StyleSheet.flatten(style) ?? {})) {
    (MARGIN_KEYS.includes(key) ? outer : inner)[key] = value;
  }
  return { outer: outer as ViewStyle, inner: inner as ViewStyle };
}

// The one box every grammar exercise shows its result in (FB754, FB755, FB763): the neutral surface of the skin,
// a coloured BORDER (success solid after a right answer, danger dashed after a wrong one), the Correct / Wrong
// badge as its first row, the explanation below it. Never a filled green (or accent) box.
// Night skin: no frame, a 6 px stripe on the left in the state colour and the title as coloured text instead of the badge (except with `frame`).
export default function AnswerFeedbackBox({
  correct,
  children,
  testID,
  badgeLabel,
  badgeTestID,
  style,
  frame,
}: {
  correct: boolean;
  children?: ReactNode;
  testID?: string;
  badgeLabel?: string;
  badgeTestID?: string;
  style?: StyleProp<ViewStyle>;
  // Night word card: keep the framed box with the badge instead of the stripe.
  frame?: boolean;
}) {
  const g = useGrammarColors();
  const { theme } = useTheme();
  const colors = Colors[theme];
  // Same source as the Night result rows (TypedKinds): the skin's own success / danger, else the theme's.
  const tone = correct ? (g.extra?.success ?? colors.success) : (g.extra?.danger ?? colors.danger);
  const border: ViewStyle = {
    borderColor: tone,
    borderTopColor: tone,
    borderRightColor: tone,
    borderBottomColor: tone,
    borderLeftColor: tone,
    borderStyle: correct || g.soft ? 'solid' : 'dashed',
  };
  if (g.soft && !frame) {
    const s = t();
    const label = badgeLabel ?? (correct ? s.games.correctFeedback : s.games.wrongFeedback);
    return (
      <View
        testID={testID}
        style={[
          { backgroundColor: g.extra?.feedbackPaper ?? g.paper, borderLeftWidth: 6, borderLeftColor: tone, borderStyle: 'solid', borderRadius: g.soft.radius, paddingVertical: 14, paddingHorizontal: 16, gap: 8 },
          style,
        ]}
      >
        <Text testID={badgeTestID} accessibilityRole="text" style={{ color: tone, fontSize: 19, fontWeight: '700' }}>
          {correct ? '✓' : '✗'} {label}
        </Text>
        {children}
      </View>
    );
  }
  const badge = <ResultBadge correct={correct} label={badgeLabel} testID={badgeTestID} borderless={!!g.soft} />;
  if (g.brutal && !g.soft) {
    const { outer, inner } = splitMargin(style);
    return (
      <BrutalBox testID={testID} fill="paper" dashed={!correct} style={outer} boxStyle={[{ padding: 16, gap: 8 }, inner, border]}>
        {badge}
        {children}
      </BrutalBox>
    );
  }
  return (
    <View testID={testID} style={[{ backgroundColor: g.paper, borderWidth: 2, borderRadius: 16, padding: 16, gap: 8 }, style, border]}>
      {badge}
      {children}
    </View>
  );
}
