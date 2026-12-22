import type { ReactNode } from 'react';
import type { ViewStyle } from 'react-native';

import Colors from '@/constants/Colors';
import { ON_FILL } from '@/constants/GrammarPalettes';
import { bestOn } from '@/constants/Skins';
import GradientFill from '@/components/GradientFill';
import { useGrammarColors } from '@/lib/grammarColors';
import { gradientStyle } from '@/lib/gradientStyle';
import { useTheme } from '@/lib/ThemeContext';

export type RightFill = { style: ViewStyle; ink: string; gradient: ReactNode };

// The fill of a right answer in the four looks, one place for the "Correct" label and the answer tiles: in Night the
// progress bar's pink-cyan gradient with white-on-gradient text, elsewhere the success green. null = an old look.
export function useRightFill(gradientTestID = 'right-fill-gradient'): RightFill | null {
  const { theme } = useTheme();
  const g = useGrammarColors();
  if (!g.soft) return null;
  const { progressFill: from, progressFill2: to } = g.extra;
  if (from && to) {
    return {
      style: { backgroundColor: from, borderWidth: 0, overflow: 'hidden', ...gradientStyle(from, to) },
      ink: g.onA,
      gradient: <GradientFill from={from} to={to} testID={gradientTestID} />,
    };
  }
  const fill = Colors[theme].successFill;
  return { style: { backgroundColor: fill }, ink: bestOn(fill, [ON_FILL, '#FFFFFF']), gradient: null };
}
