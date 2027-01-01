import type { ReactNode } from 'react';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';

import { Text } from '@/components/KText';
import { BrutalBox } from '@/components/grammar/Brutal';
import ResultBadge from '@/components/ResultBadge';
import AnswerPicture, { type AnswerPictureProps } from '@/components/AnswerPicture';
import { SadFigure, useSadLook } from '@/components/SadVerdict';
import Colors, { RESULT_TINT } from '@/constants/Colors';
import { useGrammarColors } from '@/lib/grammarColors';
import { t } from '@/lib/i18n';
import { mixColor } from '@/lib/mixColor';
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
// a FILLED box: a light tint of the state colour (success / danger) under the coloured BORDER (success solid after a
// right answer, danger dashed after a wrong one; FB779, Kálmán 2026-12-09 "Kitöltött mindenhol"), the Correct / Wrong
// badge as its first row, the explanation below it. The tint is 12 % of the state colour on the paper, so body text keeps WCAG AA.
// The four looks, a wrong answer: the sad figure (components/SadVerdict.tsx), the frame in the look's colour, plain paper
// (Night's framed box keeps its fill).
// Night skin: no frame, a 6 px stripe on the left in the state colour and the title as coloured text instead of the badge (except with `frame`).

/** The box's fill in the classic and brutal looks (`tone`: success or danger): what a coloured word inside has to be readable on. */
export const feedbackTint = (tone: string, paper: string) => mixColor(tone, paper, RESULT_TINT);

export default function AnswerFeedbackBox({
  correct,
  children,
  testID,
  badgeLabel,
  badgeTestID,
  style,
  frame,
  verdict,
  beside,
  picture,
}: {
  correct: boolean;
  children?: ReactNode;
  testID?: string;
  badgeLabel?: string;
  badgeTestID?: string;
  style?: StyleProp<ViewStyle>;
  // Night word card: keep the framed box with the badge instead of the stripe.
  frame?: boolean;
  // The result of a whole test, not of one answer: it keeps the label in every look.
  verdict?: boolean;
  // A box without content (matching's wrong pair) or a tall one (the word's picture): the figure stands beside the words.
  beside?: boolean;
  // A wrong word card in the looks: the word's picture across the top of the box with the verdict as a small label on it
  // (null = no picture: the label alone).
  picture?: AnswerPictureProps | null;
}) {
  const g = useGrammarColors();
  const { theme } = useTheme();
  const colors = Colors[theme];
  // Same source as the Night result rows (TypedKinds): the skin's own success / danger, else the theme's.
  const look = useSadLook();
  const sad = !correct && !verdict ? look : null;
  const tone = correct ? (g.extra?.success ?? colors.success) : sad?.tone ?? g.extra?.danger ?? colors.danger;
  const border: ViewStyle = {
    borderColor: tone,
    borderTopColor: tone,
    borderRightColor: tone,
    borderBottomColor: tone,
    borderLeftColor: tone,
    borderStyle: correct || g.soft ? 'solid' : 'dashed',
  };
  // Night's framed box stays filled (FB779): the words stand on their own plain plate there (SadVerdict).
  const fill = sad && sad.look !== 'night' ? g.paper : feedbackTint(tone, g.paper);
  if (g.soft && !frame) {
    const s = t();
    const label = badgeLabel ?? (correct ? s.games.correctFeedback : s.games.wrongFeedback);
    // Night keeps its stripe and the cross; the other looks frame a wrong answer and drop the cross.
    const framed = !!sad && sad.look !== 'night';
    const titleStyle = { color: correct ? colors.successText : sad?.tone ?? colors.dangerText, fontSize: 19, fontWeight: '700', textAlign: 'center' } as const;
    const title = framed ? (
      <Text testID={badgeTestID} accessibilityRole="text" style={titleStyle}>{label}</Text>
    ) : (
      <Text testID={badgeTestID} accessibilityRole="text" style={titleStyle}>
        {correct ? '✓' : '✗'} {label}
      </Text>
    );
    return (
      <View
        testID={testID}
        style={[
          { borderStyle: 'solid', borderRadius: g.soft.radius, paddingVertical: 14, paddingHorizontal: 16, gap: 8 },
          framed ? { backgroundColor: g.paper, borderWidth: 2, borderColor: tone } : { backgroundColor: g.extra?.feedbackPaper ?? g.paper, borderLeftWidth: 6, borderLeftColor: tone },
          style,
        ]}
      >
        {sad ? (
          <View testID="sad-head" style={{ flexDirection: beside ? 'row' : 'column', alignItems: 'center', justifyContent: 'center', gap: beside ? 12 : 4 }}>
            <SadFigure />
            {title}
          </View>
        ) : title}
        {children}
      </View>
    );
  }
  const badge = sad && picture !== undefined
    ? <AnswerPicture {...picture} label={badgeLabel ?? t().games.wrongFeedback} testID={badgeTestID} />
    : <ResultBadge correct={correct} label={badgeLabel} testID={badgeTestID} borderless={!!g.soft} verdict={verdict} beside={beside} />;
  if (g.brutal && !g.soft) {
    const { outer, inner } = splitMargin(style);
    return (
      <BrutalBox testID={testID} fill="paper" dashed={!correct} style={outer} boxStyle={[{ padding: 16, gap: 8, backgroundColor: fill }, inner, border]}>
        {badge}
        {children}
      </BrutalBox>
    );
  }
  return (
    <View testID={testID} style={[{ backgroundColor: fill, borderWidth: 2, borderRadius: g.soft && g.soft.radius < 8 ? 0 : 16, padding: 16, gap: 8 }, style, border, sad && picture ? { overflow: 'hidden' } : null]}>
      {badge}
      {children}
    </View>
  );
}
