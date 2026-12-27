import type { RefObject } from 'react';
import { Pressable, StyleSheet, View, type ScrollView } from 'react-native';

import { Text } from '@/components/KText';
import { BrutalBox, softTitleStyle } from '@/components/grammar/Brutal';
import Colors from '@/constants/Colors';
import { fontSize, fontWeight, radius, spacing, tapTarget } from '@/constants/Theme';
import { useGrammarColors } from '@/lib/grammarColors';
import { t } from '@/lib/i18n';
import { useTheme } from '@/lib/ThemeContext';

// Docked over the bottom of the lesson text (both skins), on the page's ground so no text shows around it: scrolls to the exercises, which start several screens down.
export default function ToExercisesButton({ scrollRef, y }: { scrollRef: RefObject<ScrollView | null>; y: number }) {
  const { theme } = useTheme();
  const colors = Colors[theme];
  const g = useGrammarColors();
  const label = t().grammar.toExercises;
  const jump = () => scrollRef.current?.scrollTo({ y: Math.max(0, y), animated: true });
  return (
    <View style={[styles.dock, { backgroundColor: colors.background }]}>
      {g.brutal ? (
        <BrutalBox testID="lesson-to-exercises" fill="a" boxStyle={styles.box} accessibilityLabel={label} onPress={jump}>
          <Text style={[styles.text, { color: g.onFill }, softTitleStyle(g)]}>{label}</Text>
        </BrutalBox>
      ) : (
        <Pressable
          testID="lesson-to-exercises"
          accessibilityRole="button"
          accessibilityLabel={label}
          style={[styles.box, styles.classic, { backgroundColor: colors.tint }]}
          onPress={jump}
        >
          <Text style={[styles.text, { color: colors.onTint }]}>{label}</Text>
        </Pressable>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  dock: { position: 'absolute', left: 0, right: 0, bottom: 0, paddingHorizontal: spacing.lg, paddingTop: spacing.sm, paddingBottom: spacing.lg },
  box: { minHeight: tapTarget, justifyContent: 'center', paddingVertical: spacing.sm },
  classic: { borderRadius: radius.md },
  text: { fontSize: fontSize.md, fontWeight: fontWeight.bold, textAlign: 'center' },
});
