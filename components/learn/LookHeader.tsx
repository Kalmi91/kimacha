import { useContext, useEffect, useRef, type ReactNode } from 'react';
import { Pressable, StyleSheet, useWindowDimensions, View } from 'react-native';
import { Text } from '@/components/KText';
import { ContinuousBar } from '@/components/grammar/Brutal';
import { SCREEN_PADDING } from '@/components/learn/pcicStyles';
import { LineIcon } from '@/components/SpeakButton';

import { useGrammarColors } from '@/lib/grammarColors';
import { DAILY_XP_GOAL } from '@/lib/dailyXp';
import { t } from '@/lib/i18n';
import { HeaderRowContext, HeaderTitleGap } from '@/lib/feedbackHeader';
import { useSkin } from '@/lib/useSkin';
import { useWideLayout } from '@/lib/useWideLayout';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

// The Learn header of the looks (the older themes keep the header inside PcicCardView). Same testIDs, actions and
// accessibility labels as that one. On a phone it takes no row of its own: the level stands beside the tab's title and
// due / new / done / XP in one small line under it, both in the navigator's header (lib/feedbackHeader.tsx), and the day's
// progress is a thin line across the screen under that header. A laptop keeps one row with big numbers above the card.
// Only the colors and the font differ between the looks.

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

type RowProps = Pick<Props, 'level' | 'onLevel' | 'onUndo' | 'counts' | 'showCounts'>;
type Column = { id: string; value: string; small: string; label: string; a11y: string; color: string };

const BIG = { level: 28, value: 22, goal: 13, label: 12 };
const SMALL = { level: 19, value: 13, label: 12 };
// A large system font enlarges the row only a little; the sizes below already hold it, so the texts do not scale themselves.
const MAX_FONT_SCALE = 1.15;
const MIN_SCALE = 0.75;
const COLUMN_GAP = 9;
const WORD_GAP = 3;
// What stands beside the title row in the navigator's header: the title's margin on both sides, the feedback button and its margin.
const BESIDE_TITLE = 2 * 16 + 48 + 20;

/** The scale at which the four counts fit in one line of `room` px: a cut number would be a wrong number. */
export function lineScale(room: number, fontScale: number, columns: Pick<Column, 'value' | 'small' | 'label'>[]): number {
  // Upper estimates of a letter's width in the looks' fonts, in em.
  const need = columns.reduce((sum, c) => sum + c.value.length * SMALL.value * 0.68 + (c.small.length * 0.62 + c.label.length * 0.6) * SMALL.label, 0);
  const gaps = columns.length * WORD_GAP + (columns.length - 1) * COLUMN_GAP;
  return Math.max(MIN_SCALE, Math.min((room - gaps) / need, fontScale, MAX_FONT_SCALE));
}

function useColumns(counts: LookCounts): Column[] {
  const g = useGrammarColors();
  const s = t();
  // What is still due stands out: in the look's red where it has one, otherwise in its accent.
  const dueColor = g.extra.wrong ?? g.a;
  const [xpValue, xpGoal] = s.pcic.badgeXp(counts.xp, DAILY_XP_GOAL).replace('XP', '').trim().split('/');
  // The label is the badge's text without its number, so no language needs a string of its own.
  const count = (id: string, n: number, full: string, color = g.ink) => ({ id, value: String(n), small: '', label: full.replace(String(n), '').trim(), a11y: full, color });
  return [
    count('due', counts.due, s.pcic.badgeDue(counts.due), dueColor),
    count('new', counts.fresh, s.pcic.badgeNew(counts.fresh)),
    count('done', counts.done, s.pcic.badgeDone(counts.done)),
    { id: 'xp', value: xpValue, small: xpGoal ? `/${xpGoal}` : '', label: 'XP', a11y: s.pcic.badgeXpA11y(counts.xp, DAILY_XP_GOAL), color: g.ink },
  ];
}

// Folk night: the numbers stand in its display font, as on its word card
const useNumberFont = () => (useSkin().skin.look === 'folk' ? 'word' : 'body');

function LevelButton({ level, onLevel, size, lineHeight, small }: { level: string; onLevel: () => void; size: number; lineHeight: number; small?: boolean }) {
  const g = useGrammarColors();
  const font = useNumberFont();
  return (
    <Pressable testID="learn-level-chip" accessibilityRole="button" onPress={onLevel} hitSlop={small ? { bottom: 10 } : undefined} style={small ? styles.levelSmall : styles.level}>
      <Text variant={font} allowFontScaling={false} style={[styles.bold, { color: g.ink, fontSize: size, lineHeight }]}>{level}</Text>
      <LineIcon name={{ ios: 'chevron.down', android: 'keyboard_arrow_down', web: 'keyboard_arrow_down' }} color={g.ink} size={18} />
    </Pressable>
  );
}

function Undo({ onUndo, small }: { onUndo: () => void; small?: boolean }) {
  const g = useGrammarColors();
  return (
    <Pressable onPress={onUndo} hitSlop={small ? { left: 12, bottom: 10 } : 12} style={small ? styles.undoSmall : styles.undo} accessibilityRole="button" accessibilityLabel={t().pcic.undo}>
      <Text allowFontScaling={!small} style={[styles.undoText, { color: g.ink }]}>↶</Text>
    </Pressable>
  );
}

// The laptop's row: the four numbers share the whole width equally.
function BigRow({ level, onLevel, onUndo, counts, showCounts }: RowProps) {
  const g = useGrammarColors();
  // Text scales the line height by this (Race day), the fixed height has to follow
  const skinScale = useSkin().skin.fontScale;
  const font = useNumberFont();
  const columns = useColumns(counts);
  const { fontScale } = useWindowDimensions();
  const scale = Math.min(fontScale, MAX_FONT_SCALE);
  return (
    <View testID="learn-look-row" style={styles.row}>
      <LevelButton level={level} onLevel={onLevel} size={BIG.level * scale} lineHeight={34 * scale} />
      <View style={styles.counts}>
        {showCounts && columns.map((c) => (
          <View key={c.id} testID={`learn-count-${c.id}`} style={styles.column} accessible accessibilityLabel={c.a11y}>
            <Text variant={font} testID={`learn-count-${c.id}-value`} numberOfLines={1} allowFontScaling={false}
              style={[styles.bold, { fontSize: BIG.value * scale, lineHeight: 30 * scale, height: 30 * scale * skinScale, color: c.color }]}>
              {c.value}
              {c.small ? <Text allowFontScaling={false} style={[styles.goal, { color: g.mu, fontSize: BIG.goal * scale, lineHeight: 15 * scale }]}>{c.small}</Text> : null}
            </Text>
            <Text testID={`learn-count-${c.id}-label`} numberOfLines={1} allowFontScaling={false} style={{ fontSize: BIG.label * scale, lineHeight: 15 * scale, color: g.mu }}>{c.label}</Text>
          </View>
        ))}
      </View>
      {/* the undo button's place is kept, so the numbers do not jump */}
      {onUndo ? <Undo onUndo={onUndo} /> : <View style={styles.undo} />}
    </View>
  );
}

// The phone's row, around the tab's title.
function TitleRow({ title, level, onLevel, onUndo, counts, showCounts }: RowProps & { title?: ReactNode }) {
  const g = useGrammarColors();
  const font = useNumberFont();
  const columns = useColumns(counts);
  const { width, fontScale } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const room = width - BESIDE_TITLE - insets.left - insets.right;
  const scale = lineScale(room, fontScale, columns);
  const big = Math.min(fontScale, MAX_FONT_SCALE);
  const label = { color: g.mu, fontSize: SMALL.label * scale, lineHeight: 16 * scale };
  return (
    <View testID="learn-look-row" style={{ width: room }}>
      <View style={styles.titleLine}>
        {title}
        {title ? <HeaderTitleGap /> : <View style={styles.fill} />}
        {onUndo && <Undo onUndo={onUndo} small />}
        <LevelButton level={level} onLevel={onLevel} size={SMALL.level * big} lineHeight={24 * big} small />
      </View>
      {showCounts && (
        <View style={styles.countLine}>
          {columns.map((c) => (
            <View key={c.id} testID={`learn-count-${c.id}`} style={styles.inline} accessible accessibilityLabel={c.a11y}>
              <Text variant={font} testID={`learn-count-${c.id}-value`} numberOfLines={1} allowFontScaling={false} style={[styles.bold, { color: c.color, fontSize: SMALL.value * scale, lineHeight: 16 * scale }]}>
                {c.value}
                {c.small ? <Text allowFontScaling={false} style={[styles.goal, label]}>{c.small}</Text> : null}
              </Text>
              <Text testID={`learn-count-${c.id}-label`} numberOfLines={1} allowFontScaling={false} style={label}>{c.label}</Text>
            </View>
          ))}
        </View>
      )}
    </View>
  );
}

// Hands the phone's row to the navigator's header. The callbacks go through a ref: a new function on every render must not
// set the header's options again.
function useRowInHeader(row: RowProps, active: boolean) {
  const setRow = useContext(HeaderRowContext);
  const inHeader = active && setRow !== null;
  const { level, showCounts, counts: { due, fresh, done, xp } } = row;
  const canUndo = !!row.onUndo;
  const latest = useRef(row);
  useEffect(() => {
    latest.current = row;
  });
  useEffect(() => {
    if (!inHeader) return;
    setRow((title) => (
      <TitleRow title={title} level={level} showCounts={showCounts} counts={{ due, fresh, done, xp }}
        onLevel={() => latest.current.onLevel()} onUndo={canUndo ? () => latest.current.onUndo?.() : undefined} />
    ));
  }, [inHeader, setRow, level, showCounts, due, fresh, done, xp, canUndo]);
  useEffect(() => {
    if (!inHeader) return;
    return () => setRow(undefined);
  }, [inHeader, setRow]);
  return inHeader;
}

export default function LookHeader({ showTired, tired, onTired, pct, ...row }: Props) {
  const g = useGrammarColors();
  const s = t();
  const wide = useWideLayout();
  const inHeader = useRowInHeader(row, !wide);
  const bar = row.showCounts && pct !== undefined;
  const tiredButton = showTired && (
    <Pressable testID="learn-tired" accessibilityRole="button" accessibilityLabel={s.pcic.tired} accessibilityState={{ selected: tired }} onPress={onTired}
      style={[styles.tired, { backgroundColor: tired ? g.a : g.paper, borderColor: tired ? g.a : g.border }]}>
      <Text style={[styles.tiredText, { color: tired ? g.onA : g.ink }]}>{s.pcic.tired}</Text>
    </Pressable>
  );
  if (wide) {
    return (
      <View testID="learn-look-header" style={styles.wrap}>
        <BigRow {...row} />
        {bar && <ContinuousBar testID="learn-progress" fillTestID="learn-progress-fill" pct={pct} height={g.extra.barEdge ? 6 : 4} />}
        {tiredButton}
      </View>
    );
  }
  if (inHeader && !bar && !showTired) return null;
  return (
    <View testID="learn-look-header" style={styles.wrap}>
      {/* the thin line is the header's lower edge, from one side of the screen to the other */}
      {bar && <ContinuousBar testID="learn-progress" fillTestID="learn-progress-fill" pct={pct} height={3} style={styles.edge} />}
      {!inHeader && <TitleRow {...row} />}
      {tiredButton}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: 8, marginBottom: 9 },
  // out of the screen's padding (pcicStyles container)
  edge: { marginTop: -SCREEN_PADDING, marginHorizontal: -SCREEN_PADDING, borderWidth: 0, borderRadius: 0 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  titleLine: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  countLine: { flexDirection: 'row', alignItems: 'center', gap: COLUMN_GAP },
  // both texts have the same line height, so the middle lines them up (baseline rows crash Android: noBaselineRows.test.ts)
  inline: { flexDirection: 'row', alignItems: 'center', gap: WORD_GAP },
  fill: { flex: 1 },
  level: { flexDirection: 'row', alignItems: 'center', gap: 2, minWidth: 44, minHeight: 44 },
  // the room above the title line belongs to the button too: a bigger place to tap, at the same spot
  levelSmall: { flexDirection: 'row', alignItems: 'center', justifyContent: 'flex-end', minWidth: 44, marginTop: -10, paddingTop: 10 },
  bold: { fontWeight: '700', fontVariant: ['tabular-nums'] },
  counts: { flex: 1, minWidth: 0, flexDirection: 'row', justifyContent: 'space-between', gap: 6, paddingLeft: 4 },
  column: { flex: 1, alignItems: 'center' },
  goal: { fontWeight: '400' },
  undo: { width: 28, marginLeft: 'auto', minHeight: 32, alignItems: 'center', justifyContent: 'center' },
  undoSmall: { width: 28, marginTop: -10, paddingTop: 10, alignItems: 'center', justifyContent: 'center' },
  undoText: { fontSize: 18 },
  tired: { alignSelf: 'flex-start', borderWidth: 1, borderRadius: 16, paddingHorizontal: 10, paddingVertical: 8 },
  tiredText: { fontSize: 13 },
});
