import { Pressable, StyleSheet, View } from 'react-native';

import { Text } from '@/components/KText';
import Colors from '@/constants/Colors';
import { fontSize, fontWeight, lineHeight, radius, spacing, tapTarget } from '@/constants/Theme';
import type { BoardMetric, BoardRow } from '@/lib/cloud/board';
import { formatMinutes, gaps } from '@/lib/cloud/boardStats';
import { t } from '@/lib/i18n';
import { useTheme } from '@/lib/ThemeContext';
import { rankText, valueText } from './boardUi';

// The own place, name and XP with the gap to the next place, and the Learn button.
export default function MeBar({ me, rows, onLearn, metric = 'xp' }: { me: { rank: number; xp: number; name: string }; rows: BoardRow[]; onLearn: () => void; metric?: BoardMetric }) {
  const { theme } = useTheme();
  const colors = Colors[theme];
  const s = t().board;
  const { toPass, lead, atTop, alone } = gaps(rows, me);
  // The second line only says what is known: the gap to the player ahead, the lead at the top, or being alone at the top.
  const time = metric === 'time';
  const hint =
    toPass !== null
      ? time ? s.needToPassTime(formatMinutes(toPass)) : s.needToPass(toPass)
      : atTop && lead !== null
        ? time ? s.leadingTime(formatMinutes(lead)) : s.leading(lead)
        : alone ? s.alone : null;
  return (
    <View testID="board-mebar" style={[styles.bar, { backgroundColor: colors.text }]}>
      <View
        testID="board-me"
        accessible
        accessibilityLabel={`${me.name}, ${rankText(metric, me.rank, me.xp)}${hint ? `, ${hint}` : ''}`}
        style={styles.open}
      >
        <Text testID="board-rank" style={[styles.big, { color: colors.background }]}>{`${me.rank}.`}</Text>
        <View style={styles.txt}>
          <Text numberOfLines={2} style={[styles.name, { color: colors.background }]}>{`${me.name} · ${valueText(metric, me.xp)}`}</Text>
          {hint ? <Text numberOfLines={1} style={[styles.hint, { color: colors.background }]}>{hint}</Text> : null}
        </View>
      </View>
      <Pressable testID="board-learn" accessibilityRole="button" accessibilityLabel={s.learn} onPress={onLearn} style={[styles.go, { backgroundColor: colors.tint }]}>
        <Text style={[styles.goText, { color: colors.onTint }]}>{s.learn}</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  bar: {
    marginBottom: spacing.sm,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    paddingVertical: spacing.sm,
    paddingLeft: spacing.lg,
    paddingRight: spacing.sm,
    borderRadius: radius.lg,
  },
  open: { flex: 1, minWidth: 0, flexDirection: 'row', alignItems: 'center', gap: spacing.md, minHeight: tapTarget },
  big: { fontSize: fontSize.xxl, lineHeight: lineHeight.xxl, fontWeight: fontWeight.bold, letterSpacing: -1 },
  txt: { flex: 1, minWidth: 0 },
  name: { fontSize: fontSize.md, lineHeight: lineHeight.md, fontWeight: fontWeight.bold },
  hint: { fontSize: fontSize.xs, lineHeight: lineHeight.xs },
  go: { minWidth: tapTarget, minHeight: tapTarget, paddingHorizontal: spacing.md, borderRadius: radius.md, alignItems: 'center', justifyContent: 'center' },
  goText: { fontWeight: fontWeight.bold },
});
