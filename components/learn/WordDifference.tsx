import { StyleSheet, View } from 'react-native';

import { Text } from '@/components/KText';
import type { WordNote } from '@/lib/learn/wordDifference';

/** In the result box: how the card's word differs from the other right words the learner typed. Nothing when they typed none. */
export default function WordDifference({ notes, color, compact }: { notes: readonly WordNote[]; color: string; compact?: boolean }) {
  if (notes.length === 0) return null;
  return (
    <View testID="word-difference" style={[styles.box, compact && styles.compact]}>
      {notes.map(({ word, note }) => (
        <Text key={word} testID="word-difference-line" style={[styles.line, compact && styles.compactLine, { color }]}>
          <Text style={styles.word}>{word} = </Text>
          {note}
        </Text>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  box: { alignSelf: 'stretch', marginTop: 10, gap: 4 },
  compact: { marginTop: 4, gap: 2 },
  line: { fontSize: 15, lineHeight: 20 },
  compactLine: { fontSize: 14, lineHeight: 18 },
  word: { fontWeight: '700' },
});
