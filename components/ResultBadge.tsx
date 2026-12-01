import { StyleSheet, View } from 'react-native';
import { Text } from '@/components/KText';

import Colors from '@/constants/Colors';
import { ON_FILL } from '@/constants/GrammarPalettes';
import { bestOn } from '@/constants/Skins';
import GradientFill from '@/components/GradientFill';
import { useGrammarColors } from '@/lib/grammarColors';
import { gradientStyle } from '@/lib/gradientStyle';
import { useTheme } from '@/lib/ThemeContext';
import { t } from '@/lib/i18n';

// User feedback: "the green should be reworked somehow too, because it
// clashes a lot. often I can't tell when it's right and when it isn't". A single shared indicator for the
// correct / incorrect answer, the same on every card type:
//   correct   = green fill from the token + ✓ + text, SOLID ink border, offset shadow
//   incorrect = red fill from the token + ✗ + text, DASHED border, no shadow
// The two differ in colour AND shape (a state colour is never the only signal).
// The text is in the UI language (s.games.correctFeedback / wrongFeedback).
export default function ResultBadge({
  correct,
  label,
  align = 'center',
  testID,
  borderless,
}: {
  correct: boolean;
  label?: string;
  align?: 'flex-start' | 'center';
  testID?: string;
  borderless?: boolean;
}) {
  const { theme } = useTheme();
  const colors = Colors[theme];
  const g = useGrammarColors();
  const s = t();
  const fill = correct ? colors.successFill : colors.danger;
  // Dark text on the fill (token: ON_FILL; success green 7.8:1, dark-mode danger 5.0:1).
  // The light-mode danger (#DC2626) was 3.9:1 under dark text, and the label (18 px) is not
  // "large" text (no bold with a custom font), so 4.5 is needed: there white (4.8:1) is better.
  const ink = bestOn(fill, [ON_FILL, '#FFFFFF']);
  const text = label ?? (correct ? s.games.correctFeedback : s.games.wrongFeedback);
  // Night (g.soft): the correct badge is the progress bar's pink-cyan gradient, borderless, white text, rounded corners; wrong keeps its colour + dashed frame.
  const grad = g.soft && correct && g.extra.progressFill && g.extra.progressFill2;
  const soft = grad ? { backgroundColor: g.extra.progressFill, borderWidth: 0, overflow: 'hidden' as const, ...gradientStyle(g.extra.progressFill, g.extra.progressFill2) } : null;
  const softInk = soft ? g.onA : ink;
  return (
    <View
      testID={testID}
      accessibilityRole="text"
      style={[
        styles.badge,
        { backgroundColor: fill, borderColor: g.ink },
        correct ? styles.solid : styles.dashed,
        borderless && { borderWidth: 0 },
        !g.brutal && styles.rounded,
        soft,
        g.soft && { borderRadius: g.soft.radius },
        { alignSelf: align },
      ]}
    >
      {grad ? <GradientFill from={g.extra.progressFill as string} to={g.extra.progressFill2 as string} testID="result-badge-gradient" /> : null}
      <Text style={[styles.glyph, { color: softInk }]}>{correct ? '✓' : '✗'}</Text>
      <Text style={[styles.label, { color: softInk }]}>{text}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  badge: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'center',
    gap: 8,
    borderWidth: 2.5,
    paddingVertical: 6,
    paddingHorizontal: 12,
  },
  solid: { borderStyle: 'solid' },
  dashed: { borderStyle: 'dashed' },
  rounded: { borderRadius: 8 },
  glyph: { fontSize: 22, fontWeight: '700' },
  label: { fontSize: 18, fontWeight: '700', flexShrink: 1 },
});
