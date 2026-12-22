import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';

import { MarkupText } from '@/components/grammar/practice/a2Text';
import { usePracticeColors } from '@/components/grammar/practice/parts';
import { Card, Chips } from '@/components/grammar/practice/PracticeSections';
import { Text } from '@/components/KText';
import { t } from '@/lib/i18n';
import { textOf, type RoundKind } from '@/lib/grammar/lessonPractice';
import type { A2Table } from '@/lib/grammar/a2Practice';
import type { ContentLang } from '@/lib/grammar/lessonTypes';
import { textOn } from '@/lib/contrast';

// The tables of an A2 lesson page ("The forms"): a verb-chip table (tap a verb, its persons and forms) or a grid, and directly under
// each one the button that opens a round of its cells and the small "n of all m done" line.

const FIRST_COL = 128;
const COL = 96;

function VerbTable({ table, lang, color, index }: { table: A2Table; lang: ContentLang; color: string; index: number }) {
  const { g, colors } = usePracticeColors();
  const [sel, setSel] = useState(0);
  const verbs = table.verbs ?? [];
  const groups = table.groups && table.groups.length > 0 ? table.groups : [{ verbs: verbs.map((_, i) => i) }];
  const ink = textOn(color, g.ink, g.bg);
  return (
    <>
      {groups.map((grp, gi) => (
        <View key={gi} style={styles.group}>
          {grp.title ? <Text style={{ color: g.mu, fontSize: 14 }}>{textOf(grp.title, lang)}</Text> : null}
          <Chips
            id={`tab${index}-${gi}`}
            labels={grp.verbs.map((v) => verbs[v].verb)}
            sel={grp.verbs.indexOf(sel)}
            onSel={(i) => setSel(grp.verbs[i])}
            color={color}
            onColor={ink}
          />
        </View>
      ))}
      <View testID={`practice-table-${index}`} accessibilityLiveRegion="polite">
        {(verbs[sel]?.rows ?? []).map((r, ri) => (
          <View key={ri} style={[styles.vrow, { borderTopColor: colors.border }]}>
            <View style={[styles.person, styles.besideForm]}>
              <MarkupText text={textOf(r.person, lang)} color={g.mu} style={styles.small} />
            </View>
            <View style={styles.form}>
              <MarkupText text={r.form} style={styles.formText} />
            </View>
            <View style={[styles.meaning, styles.besideForm]}>
              <Text style={[styles.small, { color: g.mu }]}>{textOf(r.meaning, lang)}</Text>
            </View>
          </View>
        ))}
      </View>
    </>
  );
}

function GridTable({ table, lang }: { table: A2Table; lang: ContentLang }) {
  const { g, colors } = usePracticeColors();
  const head = table.head ?? [];
  const wide = head.length > 3;
  const width = (c: number) => (wide ? (c === 0 ? FIRST_COL : COL) : undefined);
  const total = wide ? FIRST_COL + COL * (head.length - 1) : undefined;
  return (
    // a wide grid scrolls sideways inside its card, the page never does
    <ScrollView horizontal testID="practice-grid-scroll" showsHorizontalScrollIndicator contentContainerStyle={wide ? { width: total } : { flexGrow: 1 }}>
      <View style={wide ? { width: total } : styles.fullWidth}>
        <View style={styles.grow}>
          <View style={styles.vrow}>
            {head.map((h, c) => (
              <View key={c} style={[styles.cell, { width: width(c), flex: wide ? undefined : 1 }]}>
                <Text style={[styles.small, { color: g.mu }]}>{textOf(h, lang)}</Text>
              </View>
            ))}
          </View>
          {(table.rows ?? []).map((row, ri) => (
            <View key={ri} style={[styles.vrow, { borderTopColor: colors.border }]}>
              {row.map((cell, c) => (
                <View key={c} style={[styles.cell, !('form' in cell) && styles.besideForm, { width: width(c), flex: wide ? undefined : 1 }]}>
                  {'form' in cell ? (
                    <MarkupText text={cell.form} style={wide ? styles.gridForm : styles.formText} />
                  ) : (
                    <Text style={[styles.small, { color: g.mu }]}>{textOf(cell.text, lang)}</Text>
                  )}
                </View>
              ))}
            </View>
          ))}
        </View>
      </View>
    </ScrollView>
  );
}

/** One table of the lesson page with its practice button and its progress line. */
export function A2TableBlock({
  table,
  index,
  lang,
  color,
  done,
  onPractice,
}: {
  table: A2Table;
  index: number;
  lang: ContentLang;
  color: string;
  /** Cells answered right so far. */
  done: number;
  onPractice: (kind: RoundKind) => void;
}) {
  const { g } = usePracticeColors();
  const s = t();
  return (
    <View style={styles.block}>
      {table.title ? <Text style={[styles.h3, { color: g.text }]}>{textOf(table.title, lang)}</Text> : null}
      <MarkupText text={textOf(table.note, lang)} color={g.mu} style={styles.note} />
      <Card>{table.verbs ? <VerbTable table={table} lang={lang} color={color} index={index} /> : <GridTable table={table} lang={lang} />}</Card>
      <Pressable
        testID={`grammar-start-${table.id}`}
        accessibilityRole="button"
        accessibilityLabel={s.grammar.a2.practiceTable}
        onPress={() => onPractice(table.id as RoundKind)}
        style={[styles.go, { backgroundColor: g.a }]}
      >
        <Text style={{ color: g.onA, fontSize: 16, fontWeight: '600' }}>{s.grammar.a2.practiceTable}</Text>
      </Pressable>
      <Text testID={`grammar-table-done-${table.id}`} style={[styles.count, { color: g.mu }]}>
        {s.grammar.a2.tableDone(done, table.cells.length)}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  block: { gap: 8 },
  h3: { fontSize: 18, fontWeight: '700', marginTop: 12 },
  note: { fontSize: 14, lineHeight: 20 },
  group: { gap: 6 },
  vrow: { flexDirection: 'row', alignItems: 'flex-start', gap: 8, paddingVertical: 7, borderTopWidth: StyleSheet.hairlineWidth },
  person: { flex: 1.1 },
  form: { flex: 1.3 },
  meaning: { flex: 1.4 },
  cell: { paddingHorizontal: 3 },
  // small text next to an 18 px form: keeps the two first lines level
  besideForm: { paddingTop: 4 },
  small: { fontSize: 14 },
  formText: { fontSize: 18 },
  gridForm: { fontSize: 15 },
  fullWidth: { width: '100%' },
  grow: { flexGrow: 1 },
  go: { minHeight: 50, borderRadius: 14, alignItems: 'center', justifyContent: 'center', marginTop: 2 },
  count: { fontSize: 13, textAlign: 'center', marginBottom: 12 },
});
