import { useMemo, useState, type ReactNode } from 'react';
import { Pressable, StyleSheet, View, type StyleProp, type TextStyle } from 'react-native';
import { Text } from '@/components/KText';

import Colors, { isDarkTheme } from '@/constants/Colors';
import { useTheme } from '@/lib/ThemeContext';
import { useGrammarColors } from '@/lib/grammarColors';
import FormTable, { columnColor } from '@/components/grammar/FormTable';
import { formColumnsOf, formModel, type FormModel } from '@/lib/grammar/formTable';
import { markedWord, splitMarked, stripMarks } from '@/lib/grammar/markedParts';
import { Card, softCaseStyle } from '@/components/grammar/Brutal';
import { accentColor, themedInkEdgeStyle } from '@/components/grammar/Themed';
import SpeakButton from '@/components/SpeakButton';
import { GlossRuns, GlossWord, useLessonGloss } from '@/components/grammar/LessonGloss';
import { speak } from '@/lib/speech';
import { speechLang } from '@/lib/languages';
import type { ContentLang, ExamplePair, Lang4, LessonBlock } from '@/lib/grammar/lessonTypes';
import { isVerbTable, planGridTable } from '@/lib/grammar/tableShape';
import { groupTableRuns, type TableBlock } from '@/lib/grammar/tableGroups';
import { chipRunAt, isChipFollower } from '@/lib/grammar/chipGroups';
import VerbChipsTable from '@/components/grammar/VerbChipsTable';
import TapUsage from '@/components/grammar/TapUsage';
import { useContentWidth, useWideLayout } from '@/lib/useWideLayout';

// the short explanatory line under a table of several verbs (not lesson data, so it lives here,
// not in a JSON body block).
const LEGEND_CAPTION: Lang4 = {
  en: 'Each row is one person; each colour is one verb.',
  es: 'Cada fila es una persona, cada color es un verbo.',
  hu: 'Minden sor egy személy, minden szín egy ige.',
  de: 'Jede Zeile ist eine Person, jede Farbe ist ein Verb.',
};

// renderer for the LessonV2 body blocks. The JSON
// gives the structure (text/list/table/usage/contrast/tip), the component only
// draws.

interface Props {
  blocks: LessonBlock[];
  contentLang: ContentLang;
  learnedLang: string;
  // drawn directly under the `verbChips` card (the lesson screen puts its table-practice button there)
  afterChips?: ReactNode;
  /** draws a tableDrill block's button (the lesson screen owns navigation); without it the block draws nothing. */
  renderTableDrill?: (tables: string[], index: number) => ReactNode;
  /** the board of a `sounds` block, from the lesson screen for the same reason; without it the block draws nothing. */
  soundBoard?: ReactNode;
}

// A hand-marked text ("S[i]guió el camino."): the unchanged letters in `plainColor`, the changed letters
// bold in `markColor`, no background. The nested nodes carry testIDs for the tests.
const markParts = (token: string, plainColor: string, markColor: string) =>
  splitMarked(token).map((part, i) =>
    part.marked ? (
      <Text key={i} testID="mark-hl" style={{ color: markColor, fontWeight: '700' }}>
        {part.text}
      </Text>
    ) : (
      <Text key={i} testID="mark-plain" style={{ color: plainColor }}>
        {part.text}
      </Text>
    ),
  );

// Where the lesson has tappable words in the text (tap-to-translate), each word is cut out of the marked text and wrapped in
// GlossWord (the marked letters keep their style); otherwise the parts stay flat children of the Text.
function MarkedText({ mark, plainColor, markColor, style }: { mark: string; plainColor: string; markColor: string; style?: StyleProp<TextStyle> }) {
  const bare = stripMarks(mark);
  const tappable = (useLessonGloss()?.mapFor(bare).size ?? 0) > 0;
  return (
    <Text style={[style, { color: plainColor }]}>
      {tappable
        ? mark.split(/(\s+)(?![^[]*\])/).map((token, ti) => (
            <GlossWord key={ti} sentence={bare} word={stripMarks(token)}>
              {markParts(token, plainColor, markColor)}
            </GlossWord>
          ))
        : markParts(mark, plainColor, markColor)}
    </Text>
  );
}

function ExampleRow({ ex, contentLang, learnedLang, colors, markColor }: {
  ex: ExamplePair;
  contentLang: Props['contentLang'];
  learnedLang: string;
  colors: (typeof Colors)['light'];
  markColor: string;
}) {
  return (
    <View style={styles.exampleBlock}>
      <View style={styles.exampleRow}>
        {ex.mark ? (
          <MarkedText mark={ex.mark} plainColor={colors.text} markColor={markColor} style={styles.exampleEs} />
        ) : (
          <Text style={[styles.exampleEs, { color: colors.text }]}><GlossRuns text={ex.es} /></Text>
        )}
        <SpeakButton testID="lessonbody-speak" onPress={() => speak(ex.es, speechLang(learnedLang))} iconStyle={styles.speak} hitSlop={10} />
      </View>
      <Text style={[styles.exampleTr, { color: colors.tabIconDefault }]}>{ex.tr[contentLang] ?? ex.tr.en}</Text>
    </View>
  );
}

// a word-form table (persons x words), with the one-line explanation when it is a conjugation table of different verbs
function WordFormTable({ model, conjugation, contentLang, learnedLang, colors }: {
  model: FormModel;
  conjugation: boolean;
  contentLang: Props['contentLang'];
  learnedLang: string;
  colors: (typeof Colors)['light'];
}) {
  const severalVerbs = conjugation && model.columns.length > 1 && new Set(model.columns.map((c) => c.verb)).size === model.columns.length;
  return (
    <View style={styles.formBlock}>
      <FormTable model={model} learnedLang={learnedLang} />
      {severalVerbs ? (
        <Text style={[styles.legendCaption, { color: colors.tabIconDefault }]}>
          {LEGEND_CAPTION[contentLang] ?? LEGEND_CAPTION.en}
        </Text>
      ) : null}
    </View>
  );
}

// the old grid view of non-conjugation (reference) tables, but with the system
// font and flex cells so it fits without scrolling. Only with 5+ columns
// does sideways scrolling remain (`scroll`), there the cells are content-wide.
function GridTable({ header, rows, marks, contentLang, colors, markColor }: {
  header: Lang4[];
  rows: string[][];
  marks?: string[][];
  contentLang: Props['contentLang'];
  colors: (typeof Colors)['light'];
  markColor: string;
}) {
  const g = useGrammarColors();
  // the lesson body has a 16 px gutter on each side; the plan decides: fits, swapped to fit, or fixed column widths + scroll
  const screenW = useContentWidth();
  const plan = planGridTable(
    header.map((h) => h[contentLang] ?? h.en),
    rows,
    screenW - 32
  );
  const cellFor = (ci: number) => ({ flex: plan.weights[ci] });
  // the mark of a cell of the PLANNED rows (the plan may have swapped rows and columns); the first
  // column (row labels) is never marked. In a table with marks an unmarked form is shown whole, in the same grey.
  const markOf = (ri: number, ci: number): string | undefined => {
    if (!marks || ci === 0) return undefined;
    const m = plan.transposed ? marks[ci - 1]?.[ri + 1] : marks[ri]?.[ci];
    return m || plan.rows[ri]?.[ci];
  };
  if (plan.mode === 'stack') {
    // too wide for a grid on this screen: one small card per row, the row label on top, "column: value" lines below
    return (
      <View testID="grid-table-stack" style={styles.gridStack}>
        {plan.rows.map((row, ri) => (
          <View key={ri} style={[styles.gridStackCard, { borderColor: colors.tabIconDefault + '55' }, themedInkEdgeStyle(g)]}>
            <Text style={[styles.gridStackTitle, { color: g.brutal ? g.onFill : colors.text, backgroundColor: g.brutal ? g.a : colors.tint + '22' }]}>{row[0]}</Text>
            {row.slice(1).map((cell, ci) => (
              <View key={ci} style={styles.gridStackLine}>
                <Text style={[styles.gridStackLabel, { color: colors.tabIconDefault }]}>{plan.header[ci + 1]}</Text>
                {markOf(ri, ci + 1) ? (
                  <MarkedText mark={markOf(ri, ci + 1)!} plainColor={colors.tabIconDefault} markColor={markColor} style={styles.gridStackValue} />
                ) : (
                  <Text style={[styles.gridStackValue, { color: colors.text }]}><GlossRuns text={cell} /></Text>
                )}
              </View>
            ))}
          </View>
        ))}
      </View>
    );
  }
  const grid = (
    <View
      testID="grid-table"
      style={[
        styles.grid,
        { borderColor: colors.tabIconDefault + '55' },
        themedInkEdgeStyle(g),
      ]}
    >
      <View style={[styles.gridRow, { backgroundColor: g.brutal ? g.a : colors.tint + '22' }]}>
        {plan.header.map((cell, ci) => (
          <Text key={ci} style={[styles.gridCell, cellFor(ci), styles.gridHeaderCell, { color: g.brutal ? g.onFill : colors.text }]}>
            {cell}
          </Text>
        ))}
      </View>
      {plan.rows.map((row, ri) => (
        <View key={ri} style={[styles.gridRow, ri % 2 === 1 ? { backgroundColor: colors.tabIconDefault + '11' } : undefined]}>
          {row.map((cell, ci) =>
            markOf(ri, ci) ? (
              <MarkedText key={ci} mark={markOf(ri, ci)!} plainColor={colors.tabIconDefault} markColor={markColor} style={[styles.gridCell, cellFor(ci)]} />
            ) : (
              <Text key={ci} style={[styles.gridCell, cellFor(ci), ci === 0 ? styles.gridHeaderCell : undefined, { color: colors.text }]}>
                <GlossRuns text={cell} />
              </Text>
            ),
          )}
        </View>
      ))}
    </View>
  );
  return grid;
}

// consecutive one-verb conjugation tables (lib/grammar/tableGroups.ts)
// as one tabbed group: the verbs are chips, one table is visible at a time.
function TableTabs({ tables, contentLang, learnedLang, colors, titleColor }: {
  tables: TableBlock[];
  contentLang: Props['contentLang'];
  learnedLang: string;
  colors: (typeof Colors)['light'];
  titleColor: string;
}) {
  const g = useGrammarColors();
  const [sel, setSel] = useState(0);
  const cur = tables[sel] ?? tables[0];
  const model = formModel(cur, contentLang, learnedLang);
  return (
    <View style={styles.section} testID={`tables-${tables[0].id}`}>
      <View style={styles.tabRow}>
        {tables.map((tb, ti) => {
          const on = ti === sel;
          return (
            <Pressable
              key={tb.id}
              testID={`table-tab-${tb.id}`}
              accessibilityRole="button"
              accessibilityState={{ selected: on }}
              onPress={() => setSel(ti)}
              style={[
                styles.tab,
                { backgroundColor: on ? g.a : colors.card, borderColor: colors.tabIconDefault + '55' },
                themedInkEdgeStyle(g),
              ]}
            >
              <Text style={[styles.tabText, { color: on ? g.onA : colors.text }]}>{tb.header[1].es}</Text>
            </Pressable>
          );
        })}
      </View>
      <View style={styles.section} testID={`table-${cur.id}`}>
        <Text variant="title" style={[styles.sectionTitle, { color: titleColor }, softCaseStyle(g)]}>{cur.title[contentLang] ?? cur.title.en}</Text>
        {model ? <FormTable key={cur.id} model={model} learnedLang={learnedLang} rowTestID="compact-cell" /> : null}
      </View>
    </View>
  );
}

export default function LessonBody({ blocks, contentLang, learnedLang, afterChips, renderTableDrill, soundBoard }: Props) {
  const { theme } = useTheme();
  const colors = Colors[theme];
  const isDark = isDarkTheme(theme);
  const g = useGrammarColors();
  // on the brutalist palette the headings are ink-coloured (the lime / cyan fill
  // is unreadable as text on paper).
  const titleColor = accentColor(g, colors.tintText);
  const markColor = columnColor(0, isDark, colors.card);
  // a marked example takes the table colour of its verb ("S[i]guió" -> the seguir column, row 831); a word in
  // no table keeps the first column's colour
  const formColumns = useMemo(() => formColumnsOf(blocks, contentLang, learnedLang), [blocks, contentLang, learnedLang]);
  const exampleMarkColor = (ex: ExamplePair) => {
    const word = ex.mark ? markedWord(ex.mark) : undefined;
    return columnColor((word === undefined ? undefined : formColumns.get(word)) ?? 0, isDark, colors.card);
  };

  // Wide window: the reading text keeps to about 80 characters a line, the tables may use the whole column.
  const reading = useWideLayout() && styles.reading;

  const entries = groupTableRuns(blocks);
  return (
    <View style={styles.body}>
      {entries.map((entry, k) => {
        if (entry.kind === 'tabs') {
          return (
            <TableTabs
              key={entry.index}
              tables={entry.tables}
              contentLang={contentLang}
              learnedLang={learnedLang}
              colors={colors}
              titleColor={titleColor}
            />
          );
        }
        const block = entry.block;
        const i = entry.index;
        if (isChipFollower(entries, k)) return null;
        const chipTables = chipRunAt(entries, k);
        if (chipTables.length > 0) {
          return <VerbChipsTable key={i} tables={chipTables} contentLang={contentLang} learnedLang={learnedLang} footer={afterChips} />;
        }
        if ((block.kind === 'usage' || block.kind === 'contrast') && block.tap) {
          return (
            <View key={i} testID="lesson-reading" style={reading}>
              <TapUsage
                block={block}
                contentLang={contentLang}
                renderExample={(ex) => <ExampleRow ex={ex} contentLang={contentLang} learnedLang={learnedLang} colors={colors} markColor={exampleMarkColor(ex)} />}
              />
            </View>
          );
        }
        if (block.kind === 'text') {
          return (
            <View key={i} testID="lesson-reading" style={reading}>
              <Text style={[styles.text, { color: colors.text }]}>{block.text[contentLang] ?? block.text.en}</Text>
            </View>
          );
        }

        if (block.kind === 'tip') {
          return (
            <View key={i} testID="lesson-reading" style={reading}>
              <Card fill="b" classicStyle={styles.tipCard}>
                <Text style={[styles.tipText, { color: g.brutal ? g.onB : colors.text }]}>💡 {block.text[contentLang] ?? block.text.en}</Text>
              </Card>
            </View>
          );
        }

        if (block.kind === 'list' || block.kind === 'usage') {
          const points = block.kind === 'list' ? block.items : block.points;
          return (
            <View key={i} testID="lesson-reading" style={[styles.section, reading]}>
              {block.title ? (
                <Text variant="title" style={[styles.sectionTitle, { color: titleColor }, softCaseStyle(g)]}>{block.title[contentLang] ?? block.title.en}</Text>
              ) : null}
              {points.map((point, pi) => (
                <Card key={pi} classicStyle={styles.card}>
                  <Text style={[styles.pointText, { color: colors.text }]}>
                    {block.kind === 'usage' ? `${pi + 1}. ` : '• '}
                    {point.text[contentLang] ?? point.text.en}
                  </Text>
                  {point.examples.map((ex, ei) => (
                    <ExampleRow key={ei} ex={ex} contentLang={contentLang} learnedLang={learnedLang} colors={colors} markColor={exampleMarkColor(ex)} />
                  ))}
                </Card>
              ))}
            </View>
          );
        }

        if (block.kind === 'table') {
          const model = formModel(block, contentLang, learnedLang);
          return (
            <View key={i} style={styles.section} testID={`table-${block.id}`}>
              <Text variant="title" style={[styles.sectionTitle, { color: titleColor }, softCaseStyle(g)]}>{block.title[contentLang] ?? block.title.en}</Text>
              {model ? (
                <WordFormTable model={model} conjugation={isVerbTable(block.header, block.rows)} contentLang={contentLang} learnedLang={learnedLang} colors={colors} />
              ) : (
                <GridTable
                  header={block.header}
                  rows={block.rows}
                  marks={block.marks}
                  contentLang={contentLang}
                  colors={colors}
                  markColor={markColor}
                />
              )}
            </View>
          );
        }

        if (block.kind === 'contrast') {
          return (
            <View key={i} testID="lesson-reading" style={[styles.section, reading]}>
              {block.title ? (
                <Text variant="title" style={[styles.sectionTitle, { color: titleColor }, softCaseStyle(g)]}>{block.title[contentLang] ?? block.title.en}</Text>
              ) : null}
              {block.pairs.map((pair, pi) => (
                <Card key={pi} classicStyle={styles.card}>
                  <View style={styles.contrastRow}>
                    <Text style={[styles.contrastSide, { color: colors.text }]}><GlossRuns text={pair.a} /></Text>
                    <Text style={[styles.contrastVs, { color: colors.tabIconDefault }]}>·</Text>
                    <Text style={[styles.contrastSide, { color: colors.text }]}><GlossRuns text={pair.b} /></Text>
                  </View>
                  <Text style={[styles.pointText, { color: colors.tabIconDefault }]}>{pair.note[contentLang] ?? pair.note.en}</Text>
                  {pair.examples.map((ex, ei) => (
                    <ExampleRow key={ei} ex={ex} contentLang={contentLang} learnedLang={learnedLang} colors={colors} markColor={exampleMarkColor(ex)} />
                  ))}
                </Card>
              ))}
            </View>
          );
        }

        if (block.kind === 'sounds') {
          return soundBoard ? (
            <View key={i} style={[styles.section, reading]}>
              <Text variant="title" style={[styles.sectionTitle, { color: titleColor }, softCaseStyle(g)]}>{block.title[contentLang] ?? block.title.en}</Text>
              {soundBoard}
            </View>
          ) : null;
        }

        if (block.kind === 'tableDrill') {
          return renderTableDrill ? <View key={i}>{renderTableDrill(block.tables, i)}</View> : null;
        }

        return null;
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  body: { gap: 14 },
  reading: { width: '100%', maxWidth: 640, alignSelf: 'center' },
  text: { fontSize: 15, lineHeight: 23 },
  tipCard: { borderRadius: 12, padding: 12 },
  tipText: { fontSize: 14, lineHeight: 20, fontWeight: '600' },
  section: { gap: 8 },
  sectionTitle: { fontSize: 12, fontWeight: '800', textTransform: 'uppercase', letterSpacing: 0.6 },
  card: { borderRadius: 14, padding: 14, gap: 6 },
  pointText: { fontSize: 14, lineHeight: 21 },
  exampleBlock: { marginTop: 2 },
  // paddingRight: the floating 💬 button would cover the 🔊 at the row's right edge when the page scrolls under it.
  exampleRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  exampleEs: { fontSize: 15, fontWeight: '700', flex: 1 },
  exampleTr: { fontSize: 13 },
  speak: { fontSize: 16 },
  // tabbed group of one-verb tables.
  tabRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  tab: { paddingVertical: 6, paddingHorizontal: 10, borderRadius: 999, borderWidth: StyleSheet.hairlineWidth },
  tabText: { fontSize: 14, fontWeight: '700' },
  formBlock: { gap: 6 },
  legendCaption: { fontSize: 12, fontStyle: 'italic' },
  // non-conjugation (reference) tables: the old grid, monospace and
  // without a fixed minWidth; flex cells, unless scrolling because of 5+ columns.
  grid: { borderWidth: StyleSheet.hairlineWidth, borderRadius: 10, overflow: 'hidden' },
  gridRow: { flexDirection: 'row' },
  gridCell: { paddingVertical: 8, paddingHorizontal: 7, fontSize: 14.5 },
  gridHeaderCell: { fontWeight: '800' },
  gridStack: { gap: 8 },
  gridStackCard: { borderWidth: StyleSheet.hairlineWidth, borderRadius: 10, overflow: 'hidden' },
  gridStackTitle: { paddingVertical: 8, paddingHorizontal: 10, fontSize: 14.5, fontWeight: '800' },
  gridStackLine: { flexDirection: 'row', paddingVertical: 5, paddingHorizontal: 10, gap: 10 },
  gridStackLabel: { flex: 4, fontSize: 13.5 },
  gridStackValue: { flex: 5, fontSize: 14.5, fontWeight: '600' },
  contrastRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  contrastSide: { fontSize: 15, fontWeight: '700', flex: 1 },
  contrastVs: { fontSize: 13 },
});
