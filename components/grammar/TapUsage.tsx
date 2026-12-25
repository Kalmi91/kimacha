// A `usage` or `contrast` block with `tap`: ONE card, the signal words (or the form pairs) are chips, the tapped one shows its
// sentence, translation and meaning below. The sentence rows come from the lesson body (renderExample), so the mark highlight
// and the tap-to-translate words work as everywhere else in the lesson.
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
import type { ContentLang, ExamplePair, LessonBlock } from '@/lib/grammar/lessonTypes';

// the two column labels of the contrast view (not lesson data)
const SIDE_LABELS: Record<'en' | 'es' | 'hu' | 'de', [string, string]> = {
  en: ['Imperfect', 'Conditional'],
  es: ['Imperfecto', 'Condicional'],
  hu: ['Imperfektum', 'Feltételes mód'],
  de: ['Imperfekt', 'Konditional'],
};

type Block = Extract<LessonBlock, { kind: 'usage' | 'contrast' }>;

interface Props {
  block: Block;
  contentLang: ContentLang;
  renderExample: (ex: ExamplePair) => ReactNode;
}

export default function TapUsage({ block, contentLang, renderExample }: Props) {
  const { theme } = useTheme();
  const colors = Colors[theme];
  const isDark = isDarkTheme(theme);
  const g = useGrammarColors();
  const [sel, setSel] = useState(0);
  const titleColor = accentColor(g, colors.tintText);
  const title = block.title ? (
    <Text variant="title" style={[styles.title, { color: titleColor }, softCaseStyle(g)]}>{block.title[contentLang] ?? block.title.en}</Text>
  ) : null;

  if (block.kind === 'usage') {
    const point = block.points[Math.min(sel, block.points.length - 1)];
    return (
      <Card classicStyle={styles.card} boxStyle={styles.cardBox}>
        {title}
        <ChipRow>
          {block.points.map((p, i) => (
            <LessonChip key={i} testID={`tap-chip-${i}`} label={p.word ?? ''} selected={i === sel} onPress={() => setSel(i)} />
          ))}
        </ChipRow>
        <View style={[styles.say, { borderTopColor: colors.tabIconDefault + '55' }]} testID="tap-usage-view">
          {point.examples.map((ex, ei) => (
            <View key={ei}>{renderExample(ex)}</View>
          ))}
          <Text style={[styles.meaning, { color: colors.tabIconDefault }]}>{point.text[contentLang] ?? point.text.en}</Text>
        </View>
      </Card>
    );
  }

  const pair = block.pairs[Math.min(sel, block.pairs.length - 1)];
  const labels = SIDE_LABELS[contentLang as keyof typeof SIDE_LABELS] ?? SIDE_LABELS.en;
  const sides = [
    { form: pair.a, meaning: pair.aText, example: pair.examples[0], label: labels[0], color: columnColor(0, isDark, colors.card), id: 'a' },
    { form: pair.b, meaning: pair.bText, example: pair.examples[1], label: labels[1], color: columnColor(2, isDark, colors.card), id: 'b' },
  ];
  return (
    <Card classicStyle={styles.card} boxStyle={styles.cardBox}>
      {title}
      <ChipRow>
        {block.pairs.map((p, i) => (
          <LessonChip key={i} testID={`tap-chip-${i}`} label={`${p.a} / ${p.b}`} selected={i === sel} onPress={() => setSel(i)} />
        ))}
      </ChipRow>
      <View style={[styles.say, styles.two, { borderTopColor: colors.tabIconDefault + '55' }]} testID="tap-contrast-view">
        {sides.map((s) => (
          <View key={s.id} style={styles.side} testID={`tap-contrast-${s.id}`}>
            <Text style={[styles.sideLabel, { color: colors.tabIconDefault }]}>{s.label}</Text>
            <Text style={[styles.sideForm, { color: s.color }]}>{s.form}</Text>
            {s.meaning ? <Text style={[styles.meaning, { color: colors.text }]}>{s.meaning[contentLang] ?? s.meaning.en}</Text> : null}
            {s.example ? renderExample(s.example) : null}
          </View>
        ))}
      </View>
      <Text style={[styles.meaning, { color: colors.tabIconDefault }]}>{pair.note[contentLang] ?? pair.note.en}</Text>
    </Card>
  );
}

const styles = StyleSheet.create({
  card: { borderRadius: 14, padding: 14, gap: 10 },
  cardBox: { gap: 10 },
  title: { fontSize: 12, fontWeight: '800', textTransform: 'uppercase', letterSpacing: 0.6 },
  say: { borderTopWidth: StyleSheet.hairlineWidth, paddingTop: 10, gap: 6 },
  meaning: { fontSize: 13, lineHeight: 19 },
  two: { flexDirection: 'row', gap: 12 },
  side: { flex: 1, gap: 4 },
  sideLabel: { fontSize: 12 },
  sideForm: { fontSize: 20, fontWeight: '700' },
});
