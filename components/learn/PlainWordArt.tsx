import { Image, StyleSheet, View, type DimensionValue } from 'react-native';

import { plainWordArtFor } from '@/data/wordArt';
import { useGrammarColors } from '@/lib/grammarColors';

// The word's picture in the light looks: a rounded box in the look's own colour (the night backdrop is cut from the file),
// dark enough for white things. A picture with its own scene fills the box.
type Props = { itemId: string; width: DimensionValue };

export default function PlainWordArt({ itemId, width }: Props) {
  const g = useGrammarColors();
  return (
    <View testID="word-art" style={[styles.box, { width, backgroundColor: g.extra.artBg }]}>
      {/* height: 'auto' as in CardNote: on web the file's own pixel height would override the aspect ratio. */}
      <Image source={plainWordArtFor(itemId)} style={styles.art} resizeMode="cover" accessible={false} />
    </View>
  );
}

const styles = StyleSheet.create({
  box: { alignSelf: 'center', borderRadius: 16, overflow: 'hidden' },
  art: { width: '100%', height: 'auto', aspectRatio: 348 / 180 },
});
