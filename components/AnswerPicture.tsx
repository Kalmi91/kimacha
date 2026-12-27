import { useState } from 'react';
import { Image, StyleSheet, View, type ImageSourcePropType } from 'react-native';

import { SadChip } from '@/components/SadVerdict';

const RATIO = 348 / 180;
const MAX_WIDTH = 440;
/** Below this height the picture says nothing: the label stands alone. */
export const MIN_PICTURE = 56;
// The result box's padding: the picture runs out to its frame.
const BOX_PADDING = 16;

export type AnswerPictureProps = {
  source?: ImageSourcePropType;
  /** A picture that all the look's drawings share, behind the source at the same size. */
  frame?: ImageSourcePropType;
  /** The look's colour beside a picture that is narrower than the box. */
  ground?: string;
  /** Share of the full width (a screen that does not measure its room). */
  scale?: number;
  /** So many dp of height are missing on this phone: the picture gives them up. */
  shrink?: number;
};

// The top of the result box after a wrong word: the word's picture from edge to edge, the "Not quite" label on its lower edge.
export default function AnswerPicture({ source, frame, ground, scale = 1, shrink = 0, label, testID }: AnswerPictureProps & { label: string; testID?: string }) {
  const [width, setWidth] = useState(0);
  // the width of the box inside its frame, with or without the picture
  const full = Math.min(width, MAX_WIDTH) / RATIO;
  const height = full * scale - shrink;
  const shown = !!source && scale > 0 && (width === 0 ? shrink === 0 : height >= MIN_PICTURE);
  return (
    <View style={[styles.wrap, shown && styles.bleed]} onLayout={(e) => setWidth(Math.round(e.nativeEvent.layout.width) + (shown ? 0 : 2 * BOX_PADDING))}>
      {shown && (
        <View testID="answer-word-art" style={[styles.art, { backgroundColor: ground }]}>
          <View testID="word-art" style={width === 0 ? styles.unmeasured : { width: height * RATIO, height }}>
            {frame && <Image testID="word-art-frame" source={frame} style={[styles.image, styles.frame]} resizeMode="contain" accessible={false} />}
            <Image source={source} style={styles.image} resizeMode="contain" accessible={false} />
          </View>
        </View>
      )}
      <SadChip text={label} testID={testID} style={shown ? styles.onPicture : styles.alone} />
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { alignSelf: 'stretch' },
  bleed: { marginTop: -BOX_PADDING, marginHorizontal: -BOX_PADDING },
  art: { alignSelf: 'stretch', alignItems: 'center' },
  unmeasured: { width: '100%', maxWidth: MAX_WIDTH, aspectRatio: RATIO },
  frame: { position: 'absolute' },
  image: { width: '100%', height: '100%' },
  onPicture: { alignSelf: 'flex-start', marginLeft: 12, marginTop: -16 },
  // into the box's padding: a phone without room for the picture needs every line
  alone: { alignSelf: 'center', marginTop: -4 },
});
