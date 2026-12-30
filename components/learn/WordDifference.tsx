import { StyleSheet, View } from 'react-native';

import { Text } from '@/components/KText';
import { fontWeight } from '@/constants/Theme';
import { t } from '@/lib/i18n';
import type { WordNote } from '@/lib/learn/wordDifference';

/** In the result box: how the card's word differs from the other right words the learner typed. Nothing when they typed none. */
export default function WordDifference({ notes, color, compact }: { notes: readonly WordNote[]; color: string; compact?: boolean }) {
  if (notes.length === 0) return null;
  return (
    <View testID="word-difference" style={[styles.box, compact && styles.compact]}>
      <Text style={[styles.title, { color }]}>{t().pcic.differenceTitle}</Text>
      {notes.map(({ word, note }) => (
        <Text key={word} testID="word-difference-line" style={[styles.line, compact && styles.compactLine, { color }]}>
          {/* "feliz / contento": the note names each word itself ("feliz: ...; contento: ...") */}
          {note.startsWith(`${word.split(' / ')[0]}:`) ? null : <Text style={styles.word}>{word} = </Text>}
          {note}
        </Text>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  box: { alignSelf: 'stretch', marginTop: 10, gap: 4 },
  compact: { marginTop: 4, gap: 2 },
  title: { fontSize: 14, fontWeight: fontWeight.semibold },
  line: { fontSize: 15, lineHeight: 20 },
  compactLine: { fontSize: 14, lineHeight: 18 },
  word: { fontWeight: '700' },
});
