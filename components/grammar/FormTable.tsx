// THE word-form table of the grammar part: persons are rows, words are columns; the stem's own letters are muted,
// the changed letters and the ending carry the column's colour. Every screen that shows such a table uses this
// (lesson body, tabbed tables, the form drill's hint, the level test's result card and its Practice rule box).
import { useState } from 'react';
import { Pressable, StyleSheet, useWindowDimensions, View, type StyleProp, type TextStyle } from 'react-native';
import { Text } from '@/components/KText';

import Colors, { isDarkTheme } from '@/constants/Colors';
import { fontWeight } from '@/constants/Theme';
import { useTheme } from '@/lib/ThemeContext';
import { useSkin } from '@/lib/useSkin';
import { contrastRatio } from '@/lib/contrast';
import { legibleOn } from '@/constants/Skins';
import { mixColor } from '@/lib/mixColor';
import { useGrammarColors } from '@/lib/grammarColors';
import { themedInkEdgeStyle } from '@/components/grammar/Themed';
import { breakCompound, colorForm, type FormSegment } from '@/lib/grammar/formColors';
import { CELL_PAD, PERSON_PAD, planFormTable, wrapSlashes, type FormCell, type FormModel, type FormViewColumn } from '@/lib/grammar/formTable';
import { splitStemEnding, verbColumnColor } from '@/lib/grammar/tableShape';
import { useContentWidth } from '@/lib/useWideLayout';

// larger system font sizes would push the columns off the screen
const MAX_FONT_SCALE = 1.3;

// the share of the column's colour in the fill of its head
const HEAD_TINT = 0.12;

/** The column's colour from the app's verb palette, in the shade that reads better on `background`. */
export function columnColor(index: number, isDark: boolean, background: string): string {
  const own = verbColumnColor(index, isDark);
  if (contrastRatio(own, background) >= 4.5) return own;
  const other = verbColumnColor(index, !isDark);
  return legibleOn(contrastRatio(other, background) > contrastRatio(own, background) ? other : own, background);
}

interface FormTextProps {
  cell: FormCell;
  column: FormViewColumn;
  lang: string;
  color: string;
  muted: string;
  marked: boolean;
  /** Draw a form of several words on two lines. */
  broken?: boolean;
  style?: StyleProp<TextStyle>;
  testID?: string;
}

/** One form: muted stem letters, the rest bold in `color`. */
function FormText({ cell, column, lang, color, muted, marked, broken, style, testID }: FormTextProps) {
  const colored = colorForm(cell.form, column.verb, lang, { stem: column.stem, constant: column.constant, mark: cell.mark });
  const parts = broken ? breakCompound(colored) : colored;
  const look = (p: FormSegment): TextStyle => (p.stem ? { color: muted, fontWeight: '400' } : { color, fontWeight: '700' });
  const idOf = (p: FormSegment) => (p.stem ? (marked ? 'mark-plain' : 'form-stem') : p.marked ? 'mark-hl' : 'form-new');
  if (parts.length === 1) {
    return (
      <Text testID={testID ?? idOf(parts[0])} maxFontSizeMultiplier={MAX_FONT_SCALE} style={[style, look(parts[0])]}>
        {parts[0].text}
      </Text>
    );
  }
  // a plain regular form is two texts side by side (stem, ending); every other form is one text with parts
  const regular = !marked && !testID && parts.length === 2 && parts[0].stem && !cell.form.includes(' ') && splitStemEnding(cell.form, column.verb) !== null;
  if (regular) {
    return (
      <View style={styles.split} accessible accessibilityLabel={cell.form}>
        {parts.map((p, i) => (
          <Text key={i} testID={idOf(p)} maxFontSizeMultiplier={MAX_FONT_SCALE} style={[style, look(p)]}>
            {p.text}
          </Text>
        ))}
      </View>
    );
  }
  return (
    <Text testID={testID} maxFontSizeMultiplier={MAX_FONT_SCALE} style={[style, { color, fontWeight: '700' }]}>
      {parts.map((p, i) => (
        <Text key={i} testID={idOf(p)} style={look(p)}>
          {p.text}
        </Text>
      ))}
    </Text>
  );
}

interface Props {
  model: FormModel;
  learnedLang: string;
  /** The asked cell of a result card. */
  highlight?: { row: number; col: number; testID: string };
  /** Smaller rows: the Practice rule box above the keyboard. */
  compact?: boolean;
  /** testID prefix of the rows (`<prefix>-<row>`). */
  rowTestID?: string;
  /** The y of the highlighted row inside the table, so a scroll box can bring it into view. */
  onHighlightLayout?: (y: number) => void;
}

export default function FormTable({ model, learnedLang, highlight, compact = false, rowTestID, onHighlightLayout }: Props) {
  const { theme } = useTheme();
  const colors = Colors[theme];
  const isDark = isDarkTheme(theme);
  const g = useGrammarColors();
  const { skin } = useSkin();
  const { fontScale } = useWindowDimensions();
  const screenWidth = useContentWidth();
  // the width the table really gets (a card or the drill may be narrower than the lesson's 16 px gutters)
  const [measured, setMeasured] = useState(0);
  // the page the learner picked; until then the one with the asked cell
  const [picked, setPage] = useState<number | null>(null);
  const system = Math.min(fontScale || 1, MAX_FONT_SCALE);
  // a theme font of its own is usually wider than the system one
  const scale = skin.fontScale * system * (skin.fonts.body ? 1.12 : 1);
  const plan = planFormTable(model, measured || screenWidth - 32, scale, skin.fontSizeOffset ?? 0);
  const fontSize = compact ? Math.min(plan.fontSize, 14) : plan.fontSize;
  const muted = colors.tabIconDefault;
  const line = colors.tabIconDefault + '55';
  const colorOf = (ci: number) => columnColor(ci, isDark, colors.card);
  const pad = compact ? 3 : 7;
  const asked = highlight ? plan.pages.findIndex((p) => p.includes(highlight.col)) : 0;
  const shown = plan.pages[Math.min(picked ?? Math.max(asked, 0), plan.pages.length - 1)];

  const cellText = (ri: number, ci: number) => {
    const column = model.columns[ci];
    const hl = highlight?.row === ri && highlight.col === ci;
    return (
      <FormText
        cell={column.cells[ri]}
        column={column}
        lang={learnedLang}
        color={colorOf(ci)}
        muted={muted}
        marked={model.marked}
        broken={plan.breakCompounds}
        style={{ fontSize }}
        testID={hl ? highlight.testID : undefined}
      />
    );
  };

  if (plan.mode === 'stack') {
    return (
      <View testID="grid-table-stack" style={styles.stack} onLayout={(e) => setMeasured(e.nativeEvent.layout.width)}>
        {model.persons.map((person, ri) => (
          <View key={ri} testID={rowTestID ? `${rowTestID}-${ri}` : undefined} style={[styles.card, { borderColor: line, backgroundColor: colors.card }, themedInkEdgeStyle(g)]}>
            <Text style={[styles.stackPerson, { color: colors.text }]}>{person}</Text>
            {model.columns.map((column, ci) => (
              <View key={ci} style={styles.stackLine}>
                <Text style={[styles.stackVerb, { color: colorOf(ci) }]}>{column.title}</Text>
                {cellText(ri, ci)}
              </View>
            ))}
          </View>
        ))}
      </View>
    );
  }

  return (
    <View style={styles.wrap} onLayout={(e) => setMeasured(e.nativeEvent.layout.width)}>
      {plan.pages.length > 1 ? (
        <View style={styles.pages}>
          {plan.pages.map((columns, pi) => {
            const on = columns === shown;
            return (
              <Pressable
                key={pi}
                testID={`form-page-${pi}`}
                accessibilityRole="button"
                accessibilityState={{ selected: on }}
                onPress={() => setPage(pi)}
                style={[styles.chip, { backgroundColor: on ? g.a : colors.card, borderColor: line }, themedInkEdgeStyle(g)]}
              >
                <Text style={[styles.chipText, { color: on ? g.onA : colors.text }]}>{columns.map((c) => model.columns[c].title).join(' · ')}</Text>
              </Pressable>
            );
          })}
        </View>
      ) : null}
      <View testID="form-table" style={[styles.card, { borderColor: line, backgroundColor: colors.card }, themedInkEdgeStyle(g)]}>
        <View style={styles.row}>
          <View style={[styles.corner, { width: plan.personWidth }]}>
            {model.corner ? (
              <Text testID="form-corner" maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.sub, { color: muted }]}>
                {model.corner}
              </Text>
            ) : null}
          </View>
          {shown.map((ci) => {
            const column = model.columns[ci];
            const color = colorOf(ci);
            const fill = mixColor(color, colors.card, HEAD_TINT);
            return (
              <View key={ci} testID={`form-head-${ci}`} style={[styles.head, { flexGrow: plan.widths[ci], backgroundColor: fill }]}>
                <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.verb, { color: legibleOn(color, fill), fontSize: fontSize - 1 }]}>{column.title}</Text>
                {[column.note, column.meaning, column.ending].map((sub, i) =>
                  sub ? (
                    <Text key={i} maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.sub, { color: legibleOn(muted, fill) }]}>
                      {sub}
                    </Text>
                  ) : null,
                )}
              </View>
            );
          })}
        </View>
        {model.persons.map((person, ri) => (
          <View
            key={ri}
            testID={rowTestID ? `${rowTestID}-${ri}` : undefined}
            style={[styles.row, styles.bodyRow, { borderTopColor: line }]}
            onLayout={highlight?.row === ri && onHighlightLayout ? (e) => onHighlightLayout(e.nativeEvent.layout.y) : undefined}
          >
            <View style={[styles.person, { width: plan.personWidth, paddingVertical: pad }]}>
              <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.personText, { color: colors.text, fontSize: fontSize - 3 }]}>
                {wrapSlashes(person, plan.personWidth - 2 * PERSON_PAD, (fontSize - 3) * scale)}
              </Text>
            </View>
            {shown.map((ci) => (
              <View
                key={ci}
                style={[
                  styles.cell,
                  { flexGrow: plan.widths[ci], paddingVertical: pad },
                  highlight?.row === ri && highlight.col === ci ? { backgroundColor: colors.successFill + '40' } : null,
                ]}
              >
                {cellText(ri, ci)}
              </View>
            ))}
          </View>
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: 6, alignSelf: 'stretch' },
  pages: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  chip: { paddingVertical: 6, paddingHorizontal: 10, borderRadius: 999, borderWidth: StyleSheet.hairlineWidth },
  chipText: { fontSize: 13, fontWeight: fontWeight.bold },
  card: { borderWidth: 1, borderRadius: 12, overflow: 'hidden' },
  row: { flexDirection: 'row', alignItems: 'stretch' },
  bodyRow: { borderTopWidth: StyleSheet.hairlineWidth },
  head: { flexBasis: 0, flexShrink: 1, paddingVertical: 7, paddingHorizontal: CELL_PAD },
  verb: { fontWeight: '700' },
  sub: { fontSize: 12 },
  corner: { justifyContent: 'flex-end', paddingHorizontal: PERSON_PAD, paddingVertical: 7 },
  person: { justifyContent: 'center', paddingHorizontal: PERSON_PAD },
  personText: { fontWeight: '700' },
  cell: { flexBasis: 0, flexShrink: 1, justifyContent: 'center', paddingHorizontal: CELL_PAD },
  split: { flexDirection: 'row', alignItems: 'flex-end' },
  stack: { gap: 8, alignSelf: 'stretch' },
  stackPerson: { paddingVertical: 8, paddingHorizontal: 10, fontSize: 14.5, fontWeight: '800' },
  stackLine: { flexDirection: 'row', paddingVertical: 5, paddingHorizontal: 10, gap: 10 },
  stackVerb: { flex: 1, fontSize: 13.5, fontWeight: '700' },
});
