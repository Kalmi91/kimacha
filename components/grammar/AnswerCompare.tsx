import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import { Text } from '@/components/KText';

import { wordDiff } from '@/lib/charDiff';
import { t } from '@/lib/i18n';
import type { GrammarColors } from '@/lib/grammarColors';
import { softCaseStyle } from '@/components/grammar/Brutal';
import { GlossWord, useLessonGloss } from '@/components/grammar/LessonGloss';

// on a wrong answer the learner's own answer and the correct one appear one under the other, with
// the difference highlighted in both rows: in the own row the wrong letters on an inverted (dark)
// field and struck through, in the correct row the missing / differing letters on the fill colour
// and underlined. The shape (inverted field, strikethrough, underline) signals too, not only the
// colour. A difference in case is not a mistake, one in accents is (the same as the grading of the
// conjugation drill and the diff of the table deck).
// Comparison: lib/charDiff.ts wordDiff (the letters inside a mistyped word, a wrong word as a whole).
export default function AnswerCompare({
  typed,
  correct,
  g,
}: {
  typed: string;
  correct: string;
  g: GrammarColors;
}) {
  const s = t();
  const base = g.ink;
  const muted = g.mu;
  const fold = { case: true, accents: false };
  // The own row: the non-matching letters are marked; the omitted letters (missing) are not the
  // learner's writing, so they do not appear here, only in the correct row.
  const typedChars = typed.trim().length > 0 ? wordDiff(typed, correct, fold).filter((d) => !d.missing) : [];
  // The correct row: a letter that is not in the learner's answer is highlighted.
  const correctChars = wordDiff(correct, typed, fold).filter((d) => !d.missing);
  const charNode = (d: (typeof correctChars)[number], i: number) => (
    <Text
      key={i}
      style={d.wrong ? { backgroundColor: g.a, color: g.onFill, textDecorationLine: 'underline' } : undefined}
    >
      {d.ch}
    </Text>
  );
  // Tap-to-translate (only the correct row: it is shown after the answer, and it is real Spanish): inside a lesson the words
  // of the correct text are wrapped in GlossWord, the highlighted letters keep their style; elsewhere the chars stay flat.
  const tappable = (useLessonGloss()?.mapFor(correct).size ?? 0) > 0;
  const correctNodes = tappable
    ? (() => {
        const out: ReactNode[] = [];
        let word: { node: ReactNode; text: string }[] = [];
        const flush = () => {
          if (word.length === 0) return;
          const text = word.map((w) => w.text).join('');
          out.push(
            <GlossWord key={`w${out.length}`} sentence={correct} word={text}>
              {word.map((w) => w.node)}
            </GlossWord>,
          );
          word = [];
        };
        correctChars.forEach((d, i) => {
          if (/\s/.test(d.ch)) {
            flush();
            out.push(charNode(d, i));
          } else word.push({ node: charNode(d, i), text: d.ch });
        });
        flush();
        return out;
      })()
    : correctChars.map(charNode);

  return (
    <View style={styles.wrap}>
      <Text style={[styles.label, { color: muted }, softCaseStyle(g)]}>{s.grammar.yourAnswer}</Text>
      <Text testID="answer-compare-typed" style={[styles.line, { color: base }]}>
        {typedChars.length === 0 ? '–' : null}
        {typedChars.map((d, i) => (
          <Text
            key={i}
            style={d.wrong ? { backgroundColor: g.ink, color: g.bg, textDecorationLine: 'line-through' } : undefined}
          >
            {d.ch}
          </Text>
        ))}
      </Text>
      <Text style={[styles.label, { color: muted }, softCaseStyle(g)]}>{s.grammar.correctAnswer}</Text>
      <Text testID="answer-compare-correct" style={[styles.line, { color: base }]}>
        {correctNodes}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: 2 },
  label: { fontSize: 11, fontWeight: '700', textTransform: 'uppercase', marginTop: 4, textAlign: 'center' },
  line: { fontSize: 20, fontWeight: '700', flexShrink: 1, textAlign: 'center' },
});
