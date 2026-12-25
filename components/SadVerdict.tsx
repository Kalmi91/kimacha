import { Image, StyleSheet, useWindowDimensions, View } from 'react-native';

import { Text } from '@/components/KText';
import Colors from '@/constants/Colors';
import { sadArtFor } from '@/constants/lookArt';
import { useGrammarColors } from '@/lib/grammarColors';
import { useTheme } from '@/lib/ThemeContext';
import { useSkin } from '@/lib/useSkin';

// The wrong answer of the four looks, one place: the look's own sad figure and the words in the look's colour,
// no red pill and no cross. null = an old look or My mix, which keep the label.
export function useSadLook() {
  const { look } = useSkin().skin;
  const g = useGrammarColors();
  const { theme } = useTheme();
  return look ? { look, tone: g.extra.wrong ?? g.extra.danger ?? Colors[theme].danger } : null;
}

const LOW_SCREEN = 750;

export function SadFigure() {
  const sad = useSadLook();
  const { mode } = useSkin();
  const { height, fontScale } = useWindowDimensions();
  if (!sad) return null;
  const art = sadArtFor(sad.look, mode);
  const tall = height < LOW_SCREEN || fontScale > 1.15 ? 44 : 60;
  // Decorative: the words beside it say what happened.
  return <Image testID="sad-figure" source={art.source} style={{ width: tall * art.ratio, height: tall }} resizeMode="contain" accessible={false} />;
}

export default function SadVerdict({ text, testID, align = 'center', beside }: { text: string; testID?: string; align?: 'flex-start' | 'center'; beside?: boolean }) {
  const g = useGrammarColors();
  const sad = useSadLook();
  const { height } = useWindowDimensions();
  if (!sad) return null;
  // On a low screen, or above the word's own picture, the figure stands beside the words: the right word and the buttons stay in view under the box.
  return (
    <View testID={testID} accessibilityRole="text" style={[styles.box, { alignSelf: align, borderRadius: g.soft?.radius, backgroundColor: g.paper }, (beside || height < LOW_SCREEN) && styles.beside]}>
      <SadFigure />
      <Text style={[styles.text, { color: sad.tone }]}>{text}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  // no visible frame; dashed like every wrong label
  box: { alignItems: 'center', gap: 4, paddingVertical: 4, paddingHorizontal: 12, borderWidth: 0, borderStyle: 'dashed' },
  // pulled into the box's padding: the lower box lets the card scroll stop above it on a short phone
  beside: { flexDirection: 'row', gap: 10, paddingVertical: 0, marginTop: -8, marginBottom: -6 },
  text: { fontSize: 20, fontWeight: '700', textAlign: 'center' },
});
