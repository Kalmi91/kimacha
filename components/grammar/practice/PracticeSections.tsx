import { useState, type ReactNode } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { RichText, usePracticeColors } from '@/components/grammar/practice/parts';
import { Text } from '@/components/KText';
import { textOf, type LessonPractice, type Tense } from '@/lib/grammar/lessonPractice';
import { colorForm } from '@/lib/grammar/formColors';
import type { ContentLang, LessonBlock } from '@/lib/grammar/lessonTypes';

// The reading sections of the lesson page "Preterite or imperfect?": the rules, the words that go with each tense, the verbs
// whose meaning changes, the forms of one verb at a time (read from the lesson's own tables, not from the practice file).

export function SectionTitle({ children }: { children: ReactNode }) {
  const { g } = usePracticeColors();
  return <Text style={[styles.h2, { color: g.text }]}>{children}</Text>;
}

export function Card({ children, stripe }: { children: ReactNode; stripe?: string }) {
  const { g, colors } = usePracticeColors();
  return (
    <View style={[styles.card, { backgroundColor: g.paper, borderColor: colors.border }, stripe ? { borderLeftColor: stripe, borderLeftWidth: 5 } : null]}>
      {children}
    </View>
  );
}

export function Chips({ labels, sel, onSel, color, onColor, id }: { labels: string[]; sel: number; onSel: (i: number) => void; color: string; onColor: string; id: string }) {
  const { g, colors } = usePracticeColors();
  return (
    <View style={styles.chips}>
      {labels.map((label, i) => (
        <Pressable
          key={label}
          testID={`practice-chip-${id}-${i}`}
          accessibilityRole="button"
          accessibilityState={{ selected: i === sel }}
          onPress={() => onSel(i)}
          style={[styles.chip, i === sel ? { backgroundColor: color, borderColor: color } : { backgroundColor: g.bg, borderColor: colors.border }]}
        >
          <Text style={{ color: i === sel ? onColor : g.text, fontWeight: i === sel ? '700' : '400' }}>{label}</Text>
        </Pressable>
      ))}
    </View>
  );
}

export function RulesSection({ practice, lang }: { practice: LessonPractice; lang: ContentLang }) {
  const { g, tense } = usePracticeColors();
  const { rules, example, tenseNames } = practice.page;
  return (
    <>
      {rules.map((r) => (
        <Card key={r.tense} stripe={tense(r.tense)}>
          <Text style={{ color: tense(r.tense), fontSize: 18, fontWeight: '700' }}>{textOf(r.title, lang)}</Text>
          {r.points.map((p, i) => (
            <Text key={i} style={[styles.point, { color: g.text }]}>
              {`• ${textOf(p, lang)}`}
            </Text>
          ))}
        </Card>
      ))}
      <Card>
        <Text testID="practice-example" style={[styles.big, { color: g.text }]}>
          {example.parts.map((p, i) =>
            p.tense === undefined ? (
              <Text key={i}>{p.text}</Text>
            ) : (
              <Text key={i} accessibilityLabel={`${p.text} (${textOf(tenseNames[p.tense], lang)})`} style={{ color: tense(p.tense), fontWeight: '700' }}>
                {p.text}
              </Text>
            ),
          )}
        </Text>
        <Text style={{ color: g.mu }}>{textOf(example.tr, lang)}</Text>
      </Card>
    </>
  );
}

export function WordsSection({ practice, lang }: { practice: LessonPractice; lang: ContentLang }) {
  const { g, tense, onTense } = usePracticeColors();
  const { words, tenseNames } = practice.page;
  const [sel, setSel] = useState<Record<Tense, number>>({ 0: 0, 1: 0 });
  return (
    <>
      {words.map((group) => {
        const w = group.words[sel[group.tense]];
        return (
          <Card key={group.tense}>
            <Text style={{ color: tense(group.tense), fontSize: 18, fontWeight: '700' }}>{textOf(tenseNames[group.tense], lang)}</Text>
            <Chips
              id={`words-${group.tense}`}
              labels={group.words.map((x) => x.word)}
              sel={sel[group.tense]}
              onSel={(i) => setSel((cur) => ({ ...cur, [group.tense]: i }))}
              color={tense(group.tense)}
              onColor={onTense(group.tense)}
            />
            <View style={[styles.say, { borderTopColor: g.mu }]}>
              <RichText testID={`practice-say-${group.tense}`} text={w.example} markColor={tense(group.tense)} style={[styles.big, { color: g.text }]} />
              <Text style={{ color: g.mu }}>{textOf(w.tr, lang)}</Text>
              <Text style={{ color: g.mu }}>{`${w.word} = ${textOf(w.gloss, lang)}`}</Text>
            </View>
          </Card>
        );
      })}
    </>
  );
}

export function ChangeSection({ practice, lang }: { practice: LessonPractice; lang: ContentLang }) {
  const { g, tense } = usePracticeColors();
  const { change, tenseNames } = practice.page;
  const [sel, setSel] = useState(0);
  const v = change[sel];
  const col = (t: Tense, form: string, meaning: string) => (
    <View style={styles.col}>
      <Text style={{ color: g.mu, fontSize: 14 }}>{textOf(tenseNames[t], lang)}</Text>
      <Text style={{ color: tense(t), fontSize: 20, fontWeight: '700' }}>{form}</Text>
      <Text style={{ color: g.text }}>{meaning}</Text>
    </View>
  );
  return (
    <Card>
      <Chips id="change" labels={change.map((c) => c.verb)} sel={sel} onSel={setSel} color={g.a} onColor={g.onA} />
      <View testID="practice-change" style={[styles.two, { borderTopColor: g.mu }]}>
        {col(0, v.preterite, textOf(v.preteriteMeaning, lang))}
        {col(1, v.imperfect, textOf(v.imperfectMeaning, lang))}
      </View>
    </Card>
  );
}

/** One card: a chip per verb of the lesson's own ind-imp tables, and a table of the persons with the two tense columns. */
export function FormsSection({ practice, tables, lang }: { practice: LessonPractice; tables: LessonBlock[]; lang: ContentLang }) {
  const { g, colors, tense } = usePracticeColors();
  const verbs = tables.flatMap((b) => (b.kind === 'table' && b.forms && b.forms.length > 0 ? [b] : []));
  const [sel, setSel] = useState(0);
  const cur = verbs[sel];
  if (!cur || !cur.forms) return null;
  const { tenseNames } = practice.page;
  const cell = (form: string, t: Tense, key: string) => {
    const parts = colorForm(form, cur.forms![0].verb, 'es');
    return (
      <Text key={key} testID={`practice-form-${t}`} style={[styles.formCell, { color: g.mu }]}>
        {parts.map((p, i) => (
          <Text key={i} style={p.stem ? undefined : { color: tense(t), fontWeight: '700' }}>
            {p.text}
          </Text>
        ))}
      </Text>
    );
  };
  return (
    <Card>
      <Chips id="forms" labels={verbs.map((b) => b.forms![0].verb)} sel={sel} onSel={setSel} color={g.a} onColor={g.onA} />
      <View testID="practice-forms" style={styles.formTable}>
        <View style={styles.formRow}>
          <View style={styles.formPerson} />
          {([0, 1] as const).map((t) => (
            <Text key={t} testID={`practice-forms-head-${t}`} style={[styles.formHead, { color: tense(t) }]}>
              {textOf(tenseNames[t], lang)}
            </Text>
          ))}
        </View>
        {cur.rows.map((row, ri) => (
          <View key={`${cur.id}-${ri}`} style={[styles.formRow, { borderTopColor: colors.border, borderTopWidth: StyleSheet.hairlineWidth }]}>
            <Text style={[styles.formPerson, { color: g.text }]}>{String(row[0]).replace(/\//g, '/\u200b')}</Text>
            {cell(String(row[1]), 0, 'p')}
            {cell(String(row[2]), 1, 'i')}
          </View>
        ))}
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
  formTable: { gap: 0 },
  formRow: { flexDirection: 'row', alignItems: 'center', paddingVertical: 8, gap: 6 },
  formPerson: { flex: 1.1, fontSize: 15 },
  formHead: { flex: 1, fontSize: 16, fontWeight: '700' },
  formCell: { flex: 1, fontSize: 17 },
  h2: { fontSize: 22, fontWeight: '700', marginTop: 22, marginBottom: 2 },
  card: { borderRadius: 16, borderWidth: 1, padding: 16, gap: 8 },
  point: { fontSize: 16, lineHeight: 24 },
  big: { fontSize: 18, lineHeight: 28 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: { minHeight: 44, paddingHorizontal: 13, borderRadius: 12, borderWidth: 1, justifyContent: 'center' },
  say: { borderTopWidth: StyleSheet.hairlineWidth, paddingTop: 12, gap: 2, minHeight: 76 },
  two: { flexDirection: 'row', gap: 12, borderTopWidth: StyleSheet.hairlineWidth, paddingTop: 12 },
  col: { flex: 1, gap: 2 },
});
