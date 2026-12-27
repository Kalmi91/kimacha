import { Pressable, StyleSheet, useWindowDimensions, View } from 'react-native';
import { Text } from '@/components/KText';
import { ContinuousBar } from '@/components/grammar/Brutal';
import { LineIcon } from '@/components/SpeakButton';

import { useGrammarColors } from '@/lib/grammarColors';
import { DAILY_XP_GOAL } from '@/lib/dailyXp';
import { t } from '@/lib/i18n';
import { useSkin } from '@/lib/useSkin';
import { useWideLayout } from '@/lib/useWideLayout';

// The Learn header of the four looks (the older themes keep the header inside PcicCardView). Same testIDs, actions and
// accessibility labels as that one. One row in every look: the level, then due / new / done / XP as big numbers with a small
// label under each, then undo. A thin progress bar runs under the row. Only the colors and the font differ between the looks.

export type LookCounts = { due: number; fresh: number; done: number; xp: number };

type Props = {
  level: string;
  onLevel: () => void;
  showTired: boolean;
  tired: boolean;
  onTired: () => void;
  onUndo?: () => void;
  counts: LookCounts;
  /** false while typing with the keyboard up: only the buttons stay. */
  showCounts: boolean;
  /** The day's progress; absent on screens without a card. */
  pct?: number;
};

const SIZE = { level: 28, value: 22, goal: 13, label: 12 };
// A large system font enlarges the row only a little; the sizes below already hold it, so the texts do not scale themselves.
const MAX_FONT_SCALE = 1.15;
const MIN_SCALE = 0.65;
// What the letters do not get: the screen's side padding, the chevron, undo and the gaps.
const FIXED_WIDTH = 40 + 20 + 28 + 8 * 2 + 4 + 6 * 3;

/** The scale at which the level and the four columns fit in one row: a cut number would be a wrong number. */
export function rowScale(width: number, fontScale: number, level: string, columns: { value: string; small?: string; label: string }[]): number {
  // Upper estimates of a letter's width in the looks' fonts, in em.
  const need = columns.reduce(
    (sum, c) => sum + Math.max(c.value.length * SIZE.value * 0.68 + (c.small?.length ?? 0) * SIZE.goal * 0.62, c.label.length * SIZE.label * 0.6),
    level.length * SIZE.level * 0.72,
  );
  return Math.max(MIN_SCALE, Math.min((width - FIXED_WIDTH) / need, fontScale, MAX_FONT_SCALE));
}

export default function LookHeader({ level, onLevel, showTired, tired, onTired, onUndo, counts, showCounts, pct }: Props) {
  const g = useGrammarColors();
  // Text scales the line height by this (Race day), the fixed height has to follow
  const { fontScale: skinScale, look } = useSkin().skin;
  // Folk night: the big numbers stand in its display font, as on its word card
  const numbers = look === 'folk' ? 'word' : 'body';
  const s = t();
  const wide = useWideLayout();
  const { width, fontScale } = useWindowDimensions();
  // What is still due stands out: in the look's red where it has one, otherwise in its accent.
  const dueColor = g.extra.wrong ?? g.a;
  const [xpValue, xpGoal] = s.pcic.badgeXp(counts.xp, DAILY_XP_GOAL).replace('XP', '').trim().split('/');
  // The label is the badge's text without its number, so no language needs a string of its own.
  const count = (id: string, n: number, full: string, color = g.ink) => ({ id, value: String(n), small: '', label: full.replace(String(n), '').trim(), a11y: full, color });
  const columns = [
    count('due', counts.due, s.pcic.badgeDue(counts.due), dueColor),
    count('new', counts.fresh, s.pcic.badgeNew(counts.fresh)),
    count('done', counts.done, s.pcic.badgeDone(counts.done)),
    { id: 'xp', value: xpValue, small: xpGoal ? `/${xpGoal}` : '', label: 'XP', a11y: s.pcic.badgeXpA11y(counts.xp, DAILY_XP_GOAL), color: g.ink },
  ];
  const scale = rowScale(width, fontScale, level, columns);
  const valueLine = { fontSize: SIZE.value * scale, lineHeight: 30 * scale, height: 30 * scale * skinScale };
  const labelLine = { fontSize: SIZE.label * scale, lineHeight: 15 * scale };

  return (
    <View testID="learn-look-header" style={styles.wrap}>
      <View testID="learn-look-row" style={styles.row}>
        <Pressable testID="learn-level-chip" accessibilityRole="button" onPress={onLevel} style={styles.level}>
          <Text variant={numbers} allowFontScaling={false} style={[styles.bold, { color: g.ink, fontSize: SIZE.level * scale, lineHeight: 34 * scale }]}>{level}</Text>
          <LineIcon name={{ ios: 'chevron.down', android: 'keyboard_arrow_down', web: 'keyboard_arrow_down' }} color={g.ink} size={18} />
        </Pressable>
        <View style={[styles.counts, wide && styles.countsWide]}>
          {showCounts && columns.map((c) => (
            <View key={c.id} testID={`learn-count-${c.id}`} style={[styles.column, wide && styles.columnWide]} accessible accessibilityLabel={c.a11y}>
              <Text variant={numbers} testID={`learn-count-${c.id}-value`} numberOfLines={1} allowFontScaling={false} style={[styles.bold, valueLine, { color: c.color }]}>
                {c.value}
                {c.small ? <Text allowFontScaling={false} style={[styles.goal, { color: g.mu, fontSize: SIZE.goal * scale, lineHeight: 15 * scale }]}>{c.small}</Text> : null}
              </Text>
              <Text testID={`learn-count-${c.id}-label`} numberOfLines={1} allowFontScaling={false} style={[labelLine, { color: g.mu }]}>{c.label}</Text>
            </View>
          ))}
        </View>
        {onUndo ? (
          <Pressable onPress={onUndo} hitSlop={12} style={styles.undo} accessibilityRole="button" accessibilityLabel={s.pcic.undo}>
            <Text style={[styles.undoText, { color: g.ink }]}>↶</Text>
          </Pressable>
        ) : wide && <View style={styles.undo} />}
      </View>
      {showCounts && pct !== undefined && <ContinuousBar testID="learn-progress" fillTestID="learn-progress-fill" pct={pct} height={g.extra.barEdge ? 6 : 4} />}
      {showTired && (
        <Pressable testID="learn-tired" accessibilityRole="button" accessibilityLabel={s.pcic.tired} accessibilityState={{ selected: tired }} onPress={onTired}
          style={[styles.tired, { backgroundColor: tired ? g.a : g.paper, borderColor: tired ? g.a : g.border }]}>
          <Text style={[styles.tiredText, { color: tired ? g.onA : g.ink }]}>{s.pcic.tired}</Text>
        </Pressable>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: 8, marginBottom: 9 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  level: { flexDirection: 'row', alignItems: 'center', gap: 2, minWidth: 44, minHeight: 44 },
  bold: { fontWeight: '700', fontVariant: ['tabular-nums'] },
  counts: { flex: 1, minWidth: 0, maxWidth: 360, flexDirection: 'row', justifyContent: 'space-between', gap: 6, paddingLeft: 4 },
  // On a laptop the four numbers share the whole row equally; the undo button's place is kept, so they do not jump.
  countsWide: { maxWidth: '100%' },
  column: { alignItems: 'center' },
  columnWide: { flex: 1 },
  goal: { fontWeight: '400' },
  undo: { width: 28, marginLeft: 'auto', minHeight: 32, alignItems: 'center', justifyContent: 'center' },
  undoText: { fontSize: 18 },
  tired: { alignSelf: 'flex-start', borderWidth: 1, borderRadius: 16, paddingHorizontal: 10, paddingVertical: 8 },
  tiredText: { fontSize: 13 },
});
