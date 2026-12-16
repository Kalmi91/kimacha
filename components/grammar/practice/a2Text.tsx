import type { ReactNode } from 'react';
import { StyleSheet, View, type StyleProp, type TextStyle } from 'react-native';

import Flag from '@/components/grammar/Flag';
import { usePracticeColors } from '@/components/grammar/practice/parts';
import { Text } from '@/components/KText';
import { parseMarkup, trailingFlags, type MarkupSeg } from '@/lib/grammar/a2Markup';

// A text of the A2 lessons with its markup (lib/grammar/a2Markup.ts): coloured pieces, the plain stem, flags, marks and the
// underlined form.

interface Props {
  text: string;
  /** The colour of `*marked*` words and of the underlined form; undefined = they stay plain (before the answer). */
  markColor?: string;
  style?: StyleProp<TextStyle>;
  testID?: string;
  /** Replaces `___` (a gap in a table cell's meaning is shown as an ellipsis). */
  blank?: string;
  /** The text colour of the plain pieces. */
  color?: string;
  /** Put the flags at the end of the text in a row of their own, at the right (the Spain and Latin America lines). */
  flagsRight?: boolean;
}

export function MarkupText({ text, markColor, style, testID, blank, color, flagsRight }: Props) {
  const { g, marks } = usePracticeColors();
  const plain = color ?? g.text;
  const piece = (seg: MarkupSeg, i: number): ReactNode => {
    if ('flag' in seg) return <Flag key={i} country={seg.flag} />;
    if ('br' in seg) return '\n';
    const body = blank === undefined ? seg.text : seg.text.replace(/___/g, blank);
    if (seg.color) return <Text key={i} style={{ color: marks[seg.color], fontWeight: '700' }}>{body}</Text>;
    if (seg.stem) return <Text key={i} style={{ color: g.mu }}>{body}</Text>;
    const lit = (seg.mark || seg.under) && markColor !== undefined;
    return (
      <Text key={i} style={[lit ? { color: markColor, fontWeight: '700' } : null, seg.under ? styles.under : null]}>
        {body}
      </Text>
    );
  };
  const segs = parseMarkup(text);
  const { body, flags } = flagsRight ? trailingFlags(segs) : { body: segs, flags: [] };
  const words = (
    <Text testID={testID} style={[{ color: plain }, style, flags.length > 0 ? styles.grow : null]}>
      {body.map(piece)}
    </Text>
  );
  if (flags.length === 0) return words;
  return (
    <View style={styles.row}>
      {words}
      <View style={styles.flags}>
        {flags.map((c, i) => (
          <Flag key={i} country={c} />
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  under: { textDecorationLine: 'underline' },
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 },
  grow: { flex: 1 },
  flags: { flexDirection: 'row', alignItems: 'center', flexShrink: 0 },
});
