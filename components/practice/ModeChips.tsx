import { useRef } from 'react';
import { Pressable, ScrollView, StyleSheet } from 'react-native';
import { Text } from '@/components/KText';
import Colors from '@/constants/Colors';
import { fontSize, fontWeight, radius, spacing, tapTarget } from '@/constants/Theme';
import { themedEdgeStyle } from '@/components/grammar/Themed';
import { t } from '@/lib/i18n';
import { useGrammarColors } from '@/lib/grammarColors';
import { useTheme } from '@/lib/ThemeContext';
import { useWideLayout } from '@/lib/useWideLayout';

// The mode chips on top of the Practice tab (components/practice/modes.ts): Reading plus the games that are switched on.
export interface ModeChip {
  id: string;
  title: string;
}

export default function ModeChips({ chips, activeId, onSelect }: { chips: ModeChip[]; activeId: string; onSelect: (id: string) => void }) {
  const { theme } = useTheme();
  const colors = Colors[theme];
  const g = useGrammarColors();
  // A wide window: the chips stand in full rows of at most four, a mouse cannot swipe a sideways row.
  const wide = useWideLayout();
  const row = useRef<ScrollView>(null);
  // The row opens with the active chip in view (the last chips are off screen otherwise), once, when that chip is first laid out.
  const placed = useRef(false);
  return (
    <ScrollView
      ref={row}
      testID="practice-modes"
      accessibilityLabel={t().practiceTab.modesLabel}
      horizontal={!wide}
      showsHorizontalScrollIndicator={false}
      style={styles.row}
      contentContainerStyle={[styles.content, wide && styles.wrapped]}
      keyboardShouldPersistTaps="handled"
    >
      {chips.map((chip) => {
        const selected = chip.id === activeId;
        return (
          <Pressable
            key={chip.id}
            testID={`practice-mode-${chip.id}`}
            accessibilityRole="button"
            accessibilityState={{ selected }}
            onPress={() => onSelect(chip.id)}
            onLayout={
              selected
                ? (e) => {
                    if (placed.current) return;
                    placed.current = true;
                    row.current?.scrollTo({ x: Math.max(0, e.nativeEvent.layout.x - spacing.xl), animated: false });
                  }
                : undefined
            }
            style={[
              styles.chip,
              wide && styles.wideChip,
              themedEdgeStyle(g),
              { backgroundColor: selected ? colors.tint : colors.card, borderColor: selected ? colors.tint : colors.border },
            ]}
          >
            <Text style={[styles.chipText, { color: selected ? colors.onTint : colors.text }]}>{chip.title}</Text>
          </Pressable>
        );
      })}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  row: { flexGrow: 0 },
  content: { paddingHorizontal: spacing.xl, paddingTop: spacing.md, gap: spacing.sm },
  wrapped: { flexDirection: 'row', flexWrap: 'wrap' },
  chip: { minHeight: tapTarget, borderRadius: radius.full, borderWidth: 1, paddingHorizontal: spacing.lg, justifyContent: 'center' },
  // a fourth of the row, growing: no chip is left alone at the start of a second row
  wideChip: { flexGrow: 1, flexBasis: '22%', alignItems: 'center' },
  chipText: { fontSize: fontSize.md, fontWeight: fontWeight.semibold },
});
