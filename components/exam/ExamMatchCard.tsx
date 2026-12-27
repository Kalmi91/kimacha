import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { Text } from '@/components/KText';

import Colors from '@/constants/Colors';
import { fontSize, fontWeight, radius, spacing, tapTarget } from '@/constants/Theme';
import { FAB_CLEARANCE } from '@/components/learn/DockedAction';
import { useDockedAction } from '@/components/learn/DockSlot';
import { Card } from '@/components/grammar/Brutal';
import { themedEdgeStyle } from '@/components/grammar/Themed';
import ResultBadge from '@/components/ResultBadge';
import { useGrammarColors } from '@/lib/grammarColors';
import { t } from '@/lib/i18n';
import { hashString, shuffleArray } from '@/lib/shuffle';
import { useTheme } from '@/lib/ThemeContext';
import InlineAction from '@/components/learn/InlineAction';

// matching. Left column = words of the learned language, the source-language meanings below;
// tapping a meaning assigns it as the pair of the selected left row (the selection then moves to
// the next unpaired row). "Check" is only enabled when every row has a pair; if all pairs are
// right the exam moves on, otherwise the correct pairs are shown and "Next" moves on.
type Props = {
  pairs: { left: string; right: string }[];
  /** No reveal and no Next on the card: a wrong pairing reports at once (the screen shows the shared feedback). */
  instant?: boolean;
  onDone: (correct: boolean) => void;
};

export default function ExamMatchCard({ pairs, instant, onDone }: Props) {
  const { theme } = useTheme();
  const colors = Colors[theme];
  const g = useGrammarColors();
  const s = t();
  const [pool] = useState(() =>
    shuffleArray(
      pairs.map((_, i) => i),
      hashString(pairs.map((p) => p.left).join('|')),
    ),
  );
  // assigned[leftIdx] = the assigned meaning (an index into pairs), or null.
  const [assigned, setAssigned] = useState<(number | null)[]>(() => pairs.map(() => null));
  const [selected, setSelected] = useState<number | null>(0);
  const [missed, setMissed] = useState(false);

  const firstFree = (list: (number | null)[]) => {
    const i = list.findIndex((a) => a === null);
    return i < 0 ? null : i;
  };
  const pickLeft = (i: number) => {
    if (missed) return;
    const next = [...assigned];
    next[i] = null;
    setAssigned(next);
    setSelected(i);
  };
  const pickRight = (rightIdx: number) => {
    if (missed || selected === null) return;
    const next = [...assigned];
    next[selected] = rightIdx;
    setAssigned(next);
    setSelected(firstFree(next));
  };
  const allAssigned = assigned.every((a) => a !== null);
  const check = () => {
    if (assigned.every((a, i) => a === i)) onDone(true);
    else if (instant) onDone(false);
    else setMissed(true);
  };

  // Check (and Next after a wrong pairing) is a bar docked at the bottom (DockSlot); without a host the inline button stays.
  const { docked, padBottom } = useDockedAction(
    missed
      ? { tone: 'next', testID: 'exam-next', onPress: () => onDone(false) }
      : { tone: 'check', testID: 'exam-check', disabled: !allAssigned, onPress: check }
  );

  return (
    <ScrollView contentContainerStyle={[styles.scroll, docked ? { paddingBottom: padBottom } : null]}>
      <Card classicStyle={styles.card} boxStyle={styles.brutalCard}>
        <Text style={[styles.label, { color: colors.textMuted }]}>{s.exam.matchPairs}</Text>
        {pairs.map((pair, i) => (
          <Pressable
            key={pair.left}
            testID={`exam-left-${i}`}
            accessibilityRole="button"
            onPress={() => pickLeft(i)}
            style={[
              styles.row,
              themedEdgeStyle(g),
              { backgroundColor: colors.card, borderColor: selected === i && !missed ? colors.tint : colors.border },
              selected === i && !missed && styles.rowSelected,
            ]}
          >
            <Text style={[styles.word, { color: colors.text }]}>{pair.left}</Text>
            <Text style={[styles.partner, { color: assigned[i] === null ? colors.textMuted : colors.text }]}>
              {assigned[i] === null ? '…' : `→ ${pairs[assigned[i] as number].right}`}
            </Text>
          </Pressable>
        ))}
        {!missed && (
          <View style={styles.pool}>
            {pool
              .filter((rightIdx) => !assigned.includes(rightIdx))
              .map((rightIdx) => (
                <Pressable
                  key={rightIdx}
                  testID={`exam-right-${rightIdx}`}
                  accessibilityRole="button"
                  onPress={() => pickRight(rightIdx)}
                  style={[styles.chip, themedEdgeStyle(g), { backgroundColor: colors.card, borderColor: colors.border }]}
                >
                  <Text style={[styles.chipText, { color: colors.text }]}>{pairs[rightIdx].right}</Text>
                </Pressable>
              ))}
          </View>
        )}
        {missed && (
          <View style={styles.reveal}>
            <ResultBadge correct={false} label={s.games.wrongFeedback} />
            <Text style={[styles.revealLabel, { color: colors.textMuted }]}>{s.exam.correctAnswer}</Text>
            {pairs.map((pair) => (
              <Text key={pair.left} testID="exam-correct-pair" style={[styles.revealText, { color: colors.successText }]}>
                {pair.left} = {pair.right}
              </Text>
            ))}
          </View>
        )}
      </Card>
      {docked ? null : missed ? (
        <InlineAction tone="next" testID="exam-next" onPress={() => onDone(false)} />
      ) : (
        <InlineAction tone="check" testID="exam-check" onPress={check} disabled={!allAssigned} />
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  scroll: { padding: spacing.lg, paddingBottom: FAB_CLEARANCE, gap: spacing.md },
  card: { borderRadius: radius.lg, padding: spacing.lg, gap: spacing.md },
  brutalCard: { padding: spacing.lg, gap: spacing.md },
  label: { fontSize: fontSize.sm, textAlign: 'center' },
  row: {
    minHeight: tapTarget,
    borderRadius: radius.md,
    borderWidth: 1,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
  },
  rowSelected: { borderWidth: 2 },
  word: { fontSize: fontSize.md, fontWeight: fontWeight.semibold, flexShrink: 1 },
  partner: { fontSize: fontSize.md, flexShrink: 1, textAlign: 'right' },
  pool: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm, justifyContent: 'center' },
  chip: {
    minHeight: tapTarget,
    borderRadius: radius.md,
    borderWidth: 1,
    paddingHorizontal: spacing.md,
    justifyContent: 'center',
  },
  chipText: { fontSize: fontSize.md, fontWeight: fontWeight.semibold },
  reveal: { gap: spacing.xs },
  revealLabel: { fontSize: fontSize.sm, textAlign: 'center' },
  revealText: { fontSize: fontSize.md, fontWeight: fontWeight.semibold, textAlign: 'center' },
});
