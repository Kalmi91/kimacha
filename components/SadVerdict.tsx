import { Image, StyleSheet, useWindowDimensions, View, type StyleProp, type ViewStyle } from 'react-native';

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

export function SadFigure({ size }: { size?: number }) {
  const sad = useSadLook();
  const { mode } = useSkin();
  const { height, fontScale } = useWindowDimensions();
  if (!sad) return null;
  const art = sadArtFor(sad.look, mode);
  const tall = size ?? (height < LOW_SCREEN || fontScale > 1.15 ? 44 : 60);
  // Decorative: the words beside it say what happened.
  return <Image testID="sad-figure" source={art.source} style={{ width: tall * art.ratio, height: tall }} resizeMode="contain" accessible={false} />;
}

export default function SadVerdict({ text, testID, align = 'center', beside, noFigure }: { text: string; testID?: string; align?: 'flex-start' | 'center'; beside?: boolean; noFigure?: boolean }) {
  const g = useGrammarColors();
  const sad = useSadLook();
  const { height } = useWindowDimensions();
  if (!sad) return null;
  // On a low screen, or above the word's own picture, the figure stands beside the words: the right word and the buttons stay in view under the box.
  return (
    <View testID={testID} accessibilityRole="text" style={[styles.box, { alignSelf: align, borderRadius: g.soft?.radius, backgroundColor: g.paper }, (beside || noFigure || height < LOW_SCREEN) && styles.beside]}>
      {!noFigure && <SadFigure />}
      <Text style={[styles.text, { color: sad.tone }]}>{text}</Text>
    </View>
  );
}

// The same verdict as a small label: it lies on the lower edge of the word's picture (AnswerPicture), so the picture gets the room.
export function SadChip({ text, testID, style }: { text: string; testID?: string; style?: StyleProp<ViewStyle> }) {
  const g = useGrammarColors();
  const sad = useSadLook();
  if (!sad) return null;
  return (
    <View testID={testID} accessibilityRole="text" style={[styles.chip, { borderColor: sad.tone, backgroundColor: g.paper, borderRadius: g.soft && g.soft.radius < 8 ? 0 : 16 }, style]}>
      <SadFigure size={22} />
      <Text style={[styles.chipText, { color: sad.tone }]}>{text}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  // no visible frame; dashed like every wrong label
  box: { alignItems: 'center', gap: 4, paddingVertical: 4, paddingHorizontal: 12, borderWidth: 0, borderStyle: 'dashed' },
  // pulled into the box's padding: the lower box lets the card scroll stop above it on a short phone
  beside: { flexDirection: 'row', gap: 10, paddingVertical: 0, marginTop: -8, marginBottom: -6 },
  chip: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingVertical: 2, paddingLeft: 8, paddingRight: 12, borderWidth: 2 },
  chipText: { fontSize: 14, fontWeight: '700', flexShrink: 1 },
  text: { fontSize: 20, fontWeight: '700', textAlign: 'center' },
});
