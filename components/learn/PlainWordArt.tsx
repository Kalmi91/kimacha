import { Image, StyleSheet, View, type DimensionValue } from 'react-native';

import { lookWordArtFor, ownWordArtFor, type LightLook } from '@/data/wordArt';
import { useGrammarColors } from '@/lib/grammarColors';

// The word's picture in the light looks: a rounded box in the look's own colour (the night backdrop is cut from the file),
// dark enough for white things. A picture with its own scene fills the box. One line's own drawing has no box: it stands on
// the page's ground.
type Props = { itemId: string; look: LightLook; width: DimensionValue };

export default function PlainWordArt({ itemId, look, width }: Props) {
  const g = useGrammarColors();
  const bare = look === 'line' && !!ownWordArtFor(itemId, look);
  return (
    <View testID="word-art" style={bare ? { width, alignSelf: 'center' } : [styles.box, { width, backgroundColor: g.extra.artBg }]}>
      {/* height: 'auto' as in CardNote: on web the file's own pixel height would override the aspect ratio. */}
      <Image source={lookWordArtFor(itemId, look)} style={styles.art} resizeMode="cover" accessible={false} />
    </View>
  );
}

const styles = StyleSheet.create({
  box: { alignSelf: 'center', borderRadius: 16, overflow: 'hidden' },
  art: { width: '100%', height: 'auto', aspectRatio: 348 / 180 },
});
