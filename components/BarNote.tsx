import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { Text } from '@/components/KText';
import Colors from '@/constants/Colors';
import { legibleOn } from '@/constants/Skins';
import { useGrammarColors } from '@/lib/grammarColors';
import { useTheme } from '@/lib/ThemeContext';
import { useBarNote } from '@/lib/usageNote';
import { useSkin } from '@/lib/useSkin';

// The short usage message over a progress bar. A child of the view around the bar: out of the flow, so nothing moves, and as
// wide as the bar, so it stays clear of what stands beside it. No `top`: Android gives a text only the height its box may have.
export default function BarNote() {
  const [width, setWidth] = useState(0); // 0: not measured yet
  const note = useBarNote(width === 0 || width >= ROOM);
  const { theme } = useTheme();
  const g = useGrammarColors();
  const { look } = useSkin().skin;
  const page = g.brutal ? g.bg : Colors[theme].background;
  const fill = !g.brutal ? Colors[theme].tint : note?.milestone && look === 'night' ? g.b : g.a;
  return (
    <View testID="bar-note-place" pointerEvents="none" style={styles.place} onLayout={(e) => setWidth(e.nativeEvent.layout.width)}>
      {note ? (
        <Text testID="bar-note" allowFontScaling={false} numberOfLines={1} style={[styles.text, { color: legibleOn(fill, page) }]}>
          {width >= WIDE ? note.text : note.short}
        </Text>
      ) : null}
    </View>
  );
}

const ROOM = 80; // a round with a long counter beside its bar leaves less: the 💬 button says it there
const WIDE = 150;

const styles = StyleSheet.create({
  place: { position: 'absolute', left: 0, right: 0, bottom: '100%', alignItems: 'center' },
  text: { fontSize: 13, lineHeight: 15, marginBottom: 2, fontWeight: '700' },
});
