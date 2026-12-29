import { Image, StyleSheet, View, type DimensionValue } from 'react-native';

import { FOLK_FRAME } from '@/constants/lookArt';
import { ownWordArtFor, type LightLook } from '@/data/wordArt';
import { useGrammarColors } from '@/lib/grammarColors';

// The word's picture in a light look, drawn in the look's own style: a rounded box in the look's own colour, dark enough for
// white things. One line's drawing has no box: it stands on the page's ground. So does Folk
// night's, between the flowers and the dotted ground that all its pictures share. Race day's brings its own ground.
// Nothing for a word this look has no drawing of.
type Props = { itemId: string; look: LightLook; width: DimensionValue };

export default function PlainWordArt({ itemId, look, width }: Props) {
  const g = useGrammarColors();
  const source = ownWordArtFor(itemId, look);
  if (!source) return null;
  const bare = look === 'line' || look === 'race' || look === 'folk';
  return (
    <View testID="word-art" style={bare ? { width, alignSelf: 'center' } : [styles.box, { width, backgroundColor: g.extra.artBg }]}>
      {look === 'folk' && <Image testID="word-art-frame" source={FOLK_FRAME} style={[styles.art, styles.frame]} resizeMode="cover" accessible={false} />}
      {/* height: 'auto' as in CardNote: on web the file's own pixel height would override the aspect ratio. */}
      <Image source={source} style={styles.art} resizeMode="cover" accessible={false} />
    </View>
  );
}

const styles = StyleSheet.create({
  box: { alignSelf: 'center', borderRadius: 16, overflow: 'hidden' },
  art: { width: '100%', height: 'auto', aspectRatio: 348 / 180 },
  frame: { position: 'absolute', top: 0, left: 0 },
});
