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
import { sentenceBuildMatch } from '@/lib/answerMatch';
import { useGrammarColors } from '@/lib/grammarColors';
import { t } from '@/lib/i18n';
import { hashString, shuffleArray } from '@/lib/shuffle';
import { useTheme } from '@/lib/ThemeContext';
import InlineAction from '@/components/learn/InlineAction';

// sentence assembly with tiles. The source-language sentence has to be built in the target
// language; the decoy tiles come from learned words. After a correct build there is no feedback
// (it moves on), after a wrong one the correct sentence is shown.
type Props = {
  prompt: string;
  answerTokens: string[];
  /** Further right orders of the same tiles (other word orders that are also correct); never shown. */
  acceptTokens?: string[][];
  /** The original sentence with capital letter and punctuation; shown after a wrong answer (if absent, the tiles joined together). */
  sentence?: string;
  distractors: string[];
  /** The result is handed over at once (`onDone(correct)`), without the card's own reveal and Next: for a screen that shows the answer itself. */
  instant?: boolean;
  /** `given`: the tiles placed, joined by spaces. */
  onDone: (correct: boolean, given?: string) => void;
};

export default function ExamTilesCard({ prompt, answerTokens, acceptTokens, sentence, distractors, instant = false, onDone }: Props) {
  const { theme } = useTheme();
  const colors = Colors[theme];
  const g = useGrammarColors();
  const s = t();
  // Shuffled once, the positions do not change (the same seed gives the same order).
  const [bank] = useState(() => shuffleArray([...answerTokens, ...distractors], hashString(prompt)));
  const [placed, setPlaced] = useState<number[]>([]);
  const [missed, setMissed] = useState(false);

  const add = (i: number) => {
    if (!missed && !placed.includes(i)) setPlaced([...placed, i]);
  };
  const remove = (pos: number) => {
    if (!missed) setPlaced(placed.filter((_, p) => p !== pos));
  };
  const check = () => {
    const built = placed.map((i) => bank[i]);
    if ([answerTokens, ...(acceptTokens ?? [])].some((tokens) => sentenceBuildMatch(built, tokens))) onDone(true, built.join(' '));
    else if (instant) onDone(false, built.join(' '));
    else setMissed(true);
  };

  // Check (and Next after a wrong build) is a bar docked at the bottom (DockSlot); without a host the inline button stays.
  const { docked, padBottom } = useDockedAction(
    missed
      ? { tone: 'next', testID: 'exam-next', onPress: () => onDone(false) }
      : { tone: 'check', testID: 'exam-check', disabled: placed.length === 0, onPress: check }
  );

  return (
    <ScrollView contentContainerStyle={[styles.scroll, docked ? { paddingBottom: padBottom } : null]}>
      <Card classicStyle={styles.card} boxStyle={styles.brutalCard}>
        <Text style={[styles.label, { color: colors.textMuted }]}>{s.exam.buildSentence}</Text>
        <Text style={[styles.prompt, { color: colors.text }]}>{prompt}</Text>
        <View testID="exam-placed" style={[styles.placed, themedEdgeStyle(g), { borderColor: missed ? colors.danger : colors.border }]}>
          {placed.map((i, pos) => (
            <Pressable
              key={`${i}-${pos}`}
              accessibilityRole="button"
              onPress={() => remove(pos)}
              style={[styles.chip, themedEdgeStyle(g), { backgroundColor: colors.tint, borderColor: colors.tint }]}
            >
              <Text style={[styles.chipText, { color: colors.onTint }]}>{bank[i]}</Text>
            </Pressable>
          ))}
        </View>
        <View style={styles.bank}>
          {bank.map((word, i) =>
            placed.includes(i) ? (
              <View key={i} style={[styles.chip, styles.slot, themedEdgeStyle(g), { borderColor: colors.border }]}>
                <Text style={[styles.chipText, styles.hidden]}>{word}</Text>
              </View>
            ) : (
              <Pressable
                key={i}
                accessibilityRole="button"
                onPress={() => add(i)}
                style={[styles.chip, themedEdgeStyle(g), { backgroundColor: colors.card, borderColor: colors.border }]}
              >
                <Text style={[styles.chipText, { color: colors.text }]}>{word}</Text>
              </Pressable>
            ),
          )}
        </View>
        {missed && (
          <View style={styles.reveal}>
            <ResultBadge correct={false} label={s.games.wrongFeedback} />
            <Text style={[styles.revealLabel, { color: colors.textMuted }]}>{s.exam.correctAnswer}</Text>
            <Text testID="exam-correct-answer" style={[styles.revealText, { color: colors.successText }]}>
              {sentence ?? answerTokens.join(' ')}
            </Text>
          </View>
        )}
      </Card>
      {docked ? null : missed ? (
        <InlineAction tone="next" testID="exam-next" onPress={() => onDone(false)} />
      ) : (
        <InlineAction tone="check" testID="exam-check" onPress={check} disabled={placed.length === 0} />
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  scroll: { padding: spacing.lg, paddingBottom: FAB_CLEARANCE, gap: spacing.md },
  card: { borderRadius: radius.lg, padding: spacing.lg, gap: spacing.md },
  brutalCard: { padding: spacing.lg, gap: spacing.md },
  label: { fontSize: fontSize.sm, textAlign: 'center' },
  prompt: { fontSize: fontSize.lg, fontWeight: fontWeight.bold, textAlign: 'center' },
  placed: {
    minHeight: 56,
    borderWidth: 1,
    borderRadius: radius.md,
    padding: spacing.sm,
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
  },
  bank: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm, justifyContent: 'center' },
  chip: {
    minHeight: tapTarget,
    borderRadius: radius.md,
    borderWidth: 1,
    paddingHorizontal: spacing.md,
    justifyContent: 'center',
  },
  slot: { borderStyle: 'dashed' },
  chipText: { fontSize: fontSize.md, fontWeight: fontWeight.semibold },
  hidden: { opacity: 0 },
  reveal: { gap: spacing.xs },
  revealLabel: { fontSize: fontSize.sm, textAlign: 'center' },
  revealText: { fontSize: fontSize.lg, fontWeight: fontWeight.semibold, textAlign: 'center' },
});
