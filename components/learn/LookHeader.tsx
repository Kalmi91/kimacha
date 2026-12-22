import type { ReactNode } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { Text } from '@/components/KText';
import { ProgressBar } from '@/components/grammar/Themed';
import { LineIcon } from '@/components/SpeakButton';

import { useGrammarColors, type GrammarColors } from '@/lib/grammarColors';
import { useSkin } from '@/lib/useSkin';
import { DAILY_XP_GOAL } from '@/lib/dailyXp';
import { t } from '@/lib/i18n';

// The Learn header of the three looks (the older themes keep the header inside PcicCardView). Same testIDs, actions and
// accessibility labels as that one.
//   night, sweet: level button and feedback button; the count pills; the progress bar with the word total at its end.
//   radio: level and feedback boxes with a green frame; four columns, the number above its label; the progress bar.
//   line: one row (level as text, the counts as one muted text, feedback); XP, word total and the red line are LineFooter.

export type LookCounts = { total: number; due: number; fresh: number; done: number; xp: number };

type Props = {
  level: string;
  onLevel: () => void;
  showTired: boolean;
  tired: boolean;
  onTired: () => void;
  onUndo?: () => void;
  feedback: ReactNode;
  counts: LookCounts;
  /** false while typing with the keyboard up: only the buttons stay. */
  showCounts: boolean;
  /** The day's progress; absent on screens without a card. */
  pct?: number;
};

function Progress({ pct, g }: { pct: number; g: GrammarColors }) {
  return <ProgressBar testID="learn-progress" continuous pct={pct} brutalStyle={styles.bar} trackColor={g.paper} fillColor={g.a} fillProps={{ testID: 'learn-progress-fill' }} />;
}

export default function LookHeader({ level, onLevel, showTired, tired, onTired, onUndo, feedback, counts, showCounts, pct }: Props) {
  const g = useGrammarColors();
  const { skin } = useSkin();
  const s = t();
  const line = skin.look === 'line';
  const radio = skin.look === 'radio';
  const onGround = line || radio || skin.look === 'night';
  const radius = typeof skin.shape.buttonRadius === 'number' ? skin.shape.buttonRadius : 14;
  const box = { backgroundColor: g.paper, borderColor: g.border, ...(radio ? { borderWidth: 2 } : null) };
  const xp = s.pcic.badgeXp(counts.xp, DAILY_XP_GOAL);
  const pill = (label: string, filled = false, a11y?: string) => (
    <View style={[styles.pill, box, filled && { backgroundColor: g.a, borderColor: g.a }]}>
      <Text accessibilityLabel={a11y} style={[styles.pillText, { color: filled ? g.onA : g.ink }]}>{label}</Text>
    </View>
  );

  // The label is the badge's text without its number, so no language needs a string of its own.
  const column = (id: string, value: string, full: string, a11y = full) => (
    <View style={styles.column} accessible accessibilityLabel={a11y}>
      <Text testID={`learn-count-${id}-value`} style={[styles.columnValue, { color: g.ink }]}>{value}</Text>
      <Text testID={`learn-count-${id}-label`} style={[styles.columnLabel, { color: g.mu }]}>{full.replace(value, '').trim()}</Text>
    </View>
  );

  return (
    <View testID="learn-look-header" style={styles.wrap}>
      <View style={styles.row}>
        <Pressable testID="learn-level-chip" accessibilityRole="button" onPress={onLevel} style={[styles.level, line ? styles.levelPlain : [styles.levelBox, box, { borderRadius: radio ? 10 : radius }]]}>
          <Text style={[styles.levelText, { color: onGround ? g.ink : g.a }]}>{level}</Text>
          <LineIcon name={{ ios: 'chevron.down', android: 'keyboard_arrow_down', web: 'keyboard_arrow_down' }} color={onGround ? g.ink : g.a} size={20} />
        </Pressable>
        {showTired && (
          <Pressable testID="learn-tired" accessibilityRole="button" accessibilityLabel={s.pcic.tired} accessibilityState={{ selected: tired }} onPress={onTired}
            style={[styles.tired, box, tired && { backgroundColor: g.a, borderColor: g.a }]}>
            <Text style={[styles.tiredText, { color: tired ? g.onA : g.ink }]}>{s.pcic.tired}</Text>
          </Pressable>
        )}
        <View style={styles.middle}>
          {line && showCounts && (
            <Text style={[styles.lineCounts, { color: g.mu }]}>{[s.pcic.badgeDue(counts.due), s.pcic.badgeNew(counts.fresh), s.pcic.badgeDone(counts.done)].join(', ')}</Text>
          )}
        </View>
        {onUndo && (
          <Pressable onPress={onUndo} hitSlop={12} style={styles.undo} accessibilityLabel={s.pcic.undo}>
            <Text style={[styles.undoText, { color: g.ink }]}>↶</Text>
          </Pressable>
        )}
        {feedback}
      </View>
      {!line && showCounts && (
        <>
          {radio ? (
            <View style={styles.columns}>
              {column('due', String(counts.due), s.pcic.badgeDue(counts.due))}
              {column('new', String(counts.fresh), s.pcic.badgeNew(counts.fresh))}
              {column('done', String(counts.done), s.pcic.badgeDone(counts.done))}
              {column('xp', xp.replace('XP', '').trim(), xp, s.pcic.badgeXpA11y(counts.xp, DAILY_XP_GOAL))}
            </View>
          ) : (
            <View style={styles.pills}>
              {pill(s.pcic.badgeDue(counts.due), true)}
              {pill(s.pcic.badgeNew(counts.fresh))}
              {pill(s.pcic.badgeDone(counts.done))}
              {pill(xp, false, s.pcic.badgeXpA11y(counts.xp, DAILY_XP_GOAL))}
            </View>
          )}
          <View style={styles.barRow}>
            {pct === undefined ? <View style={styles.bar} /> : <Progress pct={pct} g={g} />}
            <Text style={[styles.total, { color: skin.look === 'night' ? g.mu : g.ink }]}>{s.pcic.badgeTotal(counts.total)}</Text>
          </View>
        </>
      )}
    </View>
  );
}

/** One line: the XP and the word total under the buttons, the thin red progress line right above the tab bar. */
export function LineFooter({ counts, pct, onHeight }: { counts: LookCounts; pct?: number; onHeight: (h: number) => void }) {
  const g = useGrammarColors();
  const s = t();
  return (
    <View testID="learn-line-footer" style={[styles.footer, { backgroundColor: g.bg }]} onLayout={(e) => onHeight(e.nativeEvent.layout.height)}>
      <View style={styles.footerRow}>
        <Text accessibilityLabel={s.pcic.badgeXpA11y(counts.xp, DAILY_XP_GOAL)} style={[styles.footerText, { color: g.mu }]}>{s.pcic.badgeXp(counts.xp, DAILY_XP_GOAL)}</Text>
        <Text style={[styles.footerText, { color: g.mu }]}>{s.pcic.badgeTotal(counts.total)}</Text>
      </View>
      <View style={styles.footerBar}>{pct === undefined ? null : <Progress pct={pct} g={g} />}</View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: 12, marginBottom: 12 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  level: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 4, minHeight: 44 },
  levelPlain: { minWidth: 44 },
  levelBox: { minHeight: 48, borderWidth: 1, paddingLeft: 18, paddingRight: 12 },
  levelText: { fontSize: 20, fontWeight: '600' },
  tired: { flexShrink: 1, borderWidth: 1, borderRadius: 16, paddingHorizontal: 10, paddingVertical: 8 },
  tiredText: { fontSize: 13 },
  middle: { flex: 1, alignItems: 'center' },
  lineCounts: { fontSize: 15, textAlign: 'center' },
  undo: { width: 32, minHeight: 32, alignItems: 'center', justifyContent: 'center' },
  undoText: { fontSize: 18 },
  pills: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', gap: 6 },
  pill: { borderWidth: 1, borderRadius: 14, paddingHorizontal: 11, paddingVertical: 5 },
  pillText: { fontSize: 14, fontWeight: '600' },
  columns: { flexDirection: 'row', justifyContent: 'space-between', paddingHorizontal: 4, gap: 8 },
  column: { alignItems: 'center', flexShrink: 1 },
  columnValue: { fontSize: 22, lineHeight: 26, fontWeight: '700' },
  columnLabel: { fontSize: 15, lineHeight: 19 },
  barRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  // On the ground the track shows without the edge a card needs (extra.barEdge).
  bar: { flex: 1, borderWidth: 0 },
  total: { fontSize: 15, fontWeight: '600' },
  footer: { position: 'absolute', left: 0, right: 0, bottom: 0 },
  footerRow: { flexDirection: 'row', justifyContent: 'space-between', gap: 12, paddingHorizontal: 28, paddingBottom: 8 },
  footerText: { fontSize: 15, lineHeight: 20 },
  footerBar: { flexDirection: 'row', minHeight: 4 },
});
