// The conjugation tables of a lesson with `verbChips` as ONE card: every verb is a chip (grouped under its table's title),
// one verb is selected at a time across the whole card, and its six persons are listed below. The split of a form into stem
// and ending comes only from colorForm (lib/grammar/formColors.ts) with the cell's own mark.
import { useState, type ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import { Text } from '@/components/KText';

import Colors, { isDarkTheme } from '@/constants/Colors';
import { useTheme } from '@/lib/ThemeContext';
import { useGrammarColors } from '@/lib/grammarColors';
import { columnColor } from '@/components/grammar/FormTable';
import { Card, softCaseStyle } from '@/components/grammar/Brutal';
import { accentColor } from '@/components/grammar/Themed';
import { ChipRow, LessonChip } from '@/components/grammar/LessonChip';
import { colorForm } from '@/lib/grammar/formColors';
import type { ContentLang, Lang4 } from '@/lib/grammar/lessonTypes';
import type { TableBlock } from '@/lib/grammar/tableGroups';

// the one line above the card, as parts so that the two colour words can be drawn in their colours (not lesson data)
const LEGEND: Record<'en' | 'es' | 'hu' | 'de', [string, string, string, string, string]> = {
  en: ['Tap a verb. ', 'Orange', ' is the changed stem, ', 'purple', ' is the ending.'],
  es: ['Toca un verbo. ', 'Naranja', ' es la raíz que cambia, ', 'morado', ' es la terminación.'],
  hu: ['Koppints egy igére. ', 'Narancssárga', ' a megváltozott tő, ', 'lila', ' a végződés.'],
  de: ['Tippe ein Verb an. ', 'Orange', ' ist der veränderte Stamm, ', 'Lila', ' ist die Endung.'],
};

interface Props {
  tables: TableBlock[];
  contentLang: ContentLang;
  learnedLang: string;
  /** Drawn directly under the card (the lesson's table-practice button). */
  footer?: ReactNode;
}

export default function VerbChipsTable({ tables, contentLang, learnedLang, footer }: Props) {
  const { theme } = useTheme();
  const colors = Colors[theme];
  const isDark = isDarkTheme(theme);
  const g = useGrammarColors();
  // [table, column] of the selected verb; the first verb of the first table to start with
  const [sel, setSel] = useState<[number, number]>([0, 0]);
  const stemColor = g.extra.formStem ?? columnColor(3, isDark, colors.card);
  const endColor = g.extra.formEnding ?? columnColor(2, isDark, colors.card);
  const legend = LEGEND[contentLang as keyof typeof LEGEND] ?? LEGEND.en;
  const table = tables[sel[0]] ?? tables[0];
  const ci = sel[1] + 1;
  const verb = table.header[ci].es;
  const showEn = contentLang === 'en' && !!table.enPrompt;
  const titleColor = accentColor(g, colors.tintText);

  return (
    <View style={styles.section} testID={`verbchips-${tables[0].id}`}>
      <Text style={[styles.legend, { color: colors.tabIconDefault }]}>
        {legend[0]}
        <Text style={{ color: stemColor, fontWeight: '700' }}>{legend[1]}</Text>
        {legend[2]}
        <Text style={{ color: endColor, fontWeight: '700' }}>{legend[3]}</Text>
        {legend[4]}
      </Text>
      <Card classicStyle={styles.card} boxStyle={styles.cardBox}>
        {tables.map((t, ti) => (
          <View key={t.id} style={styles.group}>
            <Text style={[styles.label, { color: titleColor }, softCaseStyle(g)]}>{(t.title as Lang4)[contentLang] ?? t.title.en}</Text>
            <ChipRow>
              {t.header.slice(1).map((h, hi) => (
                <LessonChip
                  key={h.es}
                  testID={`verbchip-${h.es}`}
                  label={h.es}
                  selected={sel[0] === ti && sel[1] === hi}
                  onPress={() => setSel([ti, hi])}
                />
              ))}
            </ChipRow>
          </View>
        ))}
        <View style={styles.rows} testID="verbchips-rows">
          {table.rows.map((row, ri) => {
            const form = row[ci];
            const parts = colorForm(form, verb, learnedLang, { mark: table.marks?.[ri]?.[ci] || undefined });
            return (
              <View key={ri} testID={`verbchips-row-${ri}`} style={[styles.row, { borderTopColor: colors.tabIconDefault + '55' }]}>
                {/* a zero-width space after each slash lets "ellos/ellas/ustedes" wrap instead of pushing the form column sideways */}
                <Text style={[styles.person, { color: colors.tabIconDefault }]}>{row[0].replace(/\//g, '/\u200B')}</Text>
                <Text style={styles.form} accessibilityLabel={form}>
                  {parts.map((p, i) => (
                    <Text
                      key={i}
                      testID={p.stem ? 'chip-form-stem' : p.marked ? 'chip-form-marked' : 'chip-form-ending'}
                      style={p.stem ? { color: colors.tabIconDefault, fontWeight: '400' } : { color: p.marked ? stemColor : endColor, fontWeight: '700' }}
                    >
                      {p.text}
                    </Text>
                  ))}
                </Text>
                {showEn ? (
                  <Text testID={`verbchips-en-${ri}`} style={[styles.en, { color: colors.tabIconDefault }]}>
                    {table.enPrompt?.[ri]?.[sel[1]]}
                  </Text>
                ) : null}
              </View>
            );
          })}
        </View>
      </Card>
      {footer}
    </View>
  );
}

const styles = StyleSheet.create({
  section: { gap: 8 },
  legend: { fontSize: 13, lineHeight: 19 },
  card: { borderRadius: 14, padding: 14, gap: 12 },
  cardBox: { gap: 12 },
  group: { gap: 6 },
  label: { fontSize: 12, fontWeight: '800', textTransform: 'uppercase', letterSpacing: 0.6 },
  rows: { marginTop: 2 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 7, borderTopWidth: StyleSheet.hairlineWidth },
  person: { flex: 4, fontSize: 13 },
  form: { flex: 5, fontSize: 18 },
  en: { flex: 5, fontSize: 13 },
});
