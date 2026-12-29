import { Image, StyleSheet, useWindowDimensions, View } from 'react-native';
import { Text } from '@/components/KText';

import Colors from '@/constants/Colors';
import { lookArtFor } from '@/constants/lookArt';
import { TAB_HEADER_HEIGHT } from '@/constants/Theme';
import { ownWordArtFor } from '@/data/wordArt';
import type { GrammarColors } from '@/lib/grammarColors';
import { t } from '@/lib/i18n';
import type { Lang } from '@/lib/languagePair';
import type { IntroSides } from '@/lib/learn/introCard';
import SpeakButton from '@/components/SpeakButton';
import CardNote from '@/components/learn/CardNote';
import PlainWordArt from '@/components/learn/PlainWordArt';
import WebSoundHint from '@/components/learn/WebSoundHint';
import WordMeaning from '@/components/learn/WordMeaning';
import { artScale, NIGHT_MAX_WIDTH } from '@/components/learn/NightWordCard';
import { fitLookWord, rowText, wordSpeakers } from '@/components/learn/wordCardParts';
import { useSkin } from '@/lib/useSkin';
import { useWideLayout } from '@/lib/useWideLayout';

type ColorScheme = (typeof Colors)['light'];

// Look A (Kitchen radio), the new-word card: a shelf with a radio, a flower pot and a cup standing on a white card with
// a green frame, "New word" in red, the word large and green with a round speaker. Short screen / large font: the shelf
// shrinks and goes first. Wide window: the shelf stands beside the card, both on the same floor. A word with its own
// picture shows that in the shelf's place.

// The picture is taller than the shelf: narrower, so that the card under it stays whole on a phone.
const PICTURE_SHARE = 0.76;

type Props = { sides: IntroSides; itemId?: string; target: Lang; colors: ColorScheme; g: GrammarColors };

export default function RadioWordCard({ sides, itemId, target, colors, g }: Props) {
  const s = t();
  const { width, height, fontScale } = useWindowDimensions();
  const column = Math.min(width, NIGHT_MAX_WIDTH) - 40;
  // the card's own padding and frame, the speaker and the gap
  const size = fitLookWord(sides.word, 56, column - 40 - 70, 0.64, fontScale, 0.59);
  const say = wordSpeakers(sides, target);
  const wide = useWideLayout();
  const picture = itemId && ownWordArtFor(itemId, 'radio') ? itemId : undefined;
  const scale = wide ? 1 : artScale(picture ? height : height - TAB_HEADER_HEIGHT, fontScale);
  const art = lookArtFor('radio', useSkin().mode);
  return (
    <View testID="radio-word" style={[styles.wrap, wide && styles.wideWrap]}>
      {/* row-reverse on a wide window: the card stays first in the reading and Tab order, the shelf stands left of it */}
      <View testID="learn-card" style={[styles.card, { backgroundColor: g.paper, borderColor: g.border }, wide && styles.side]}>
        <Text style={[styles.badge, { color: g.c }]}>{s.pcic.newWord}</Text>
        <View style={styles.row}>
          <Text variant="word" testID="intro-word" style={[styles.word, { color: g.a, fontSize: size, lineHeight: Math.round(size * 1.3) }]}>{sides.word}</Text>
          <SpeakButton testID="intro-speak-word" onPress={say.word} size={60} round tones={{ bg: g.a, icon: g.onA }} />
        </View>
        <WordMeaning text={sides.translation} style={[styles.meaning, { color: g.ink }]} />
        <WebSoundHint texts={{ [target]: sides.word }} color={colors.warning} />
        <CardNote image={sides.image} colors={colors} />
        {sides.example && (
          <View>
            <View style={styles.row}>
              <Text testID="intro-example" style={[styles.example, { color: g.ink }]}>{sides.example.text}</Text>
              <SpeakButton testID="intro-speak-example" onPress={say.example} size={40} round tones={{ bg: g.bg, icon: g.a }} />
            </View>
            <Text testID="intro-example-translation" style={[styles.exampleTr, { color: g.mu }]}>{sides.example.translation}</Text>
          </View>
        )}
      </View>
      {!sides.image && scale > 0 && picture && (
        <View style={[styles.picture, wide && styles.side]}>
          <PlainWordArt itemId={picture} look="radio" width={wide ? '100%' : column * scale * PICTURE_SHARE} />
        </View>
      )}
      {!sides.image && scale > 0 && !picture && (
        <View testID="look-art" style={[styles.art, wide && styles.side]}>
          {/* height: 'auto' as in CardNote: on web the file's own pixel height would override the aspect ratio. */}
          <Image source={art.source} style={wide ? [styles.shelfWide, { aspectRatio: art.ratio }] : { width: column * scale, height: (column * scale) / art.ratio }} accessible={false} />
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  // column-reverse: the card comes first in the reading order and the shelf is drawn above it, standing on its top edge
  wrap: { width: '100%', maxWidth: NIGHT_MAX_WIDTH, alignSelf: 'center', flexGrow: 1, justifyContent: 'center', flexDirection: 'column-reverse' },
  wideWrap: { flexGrow: 0, paddingTop: 16, maxWidth: 2 * NIGHT_MAX_WIDTH + 20, flexDirection: 'row-reverse', alignItems: 'flex-end', gap: 20 },
  side: { flex: 1, maxWidth: NIGHT_MAX_WIDTH },
  art: { alignItems: 'center' },
  // column-reverse: the gap between the picture and the card below it
  picture: { marginBottom: 12 },
  shelfWide: { width: '100%', height: 'auto' },
  card: { borderWidth: 2, borderRadius: 12, paddingTop: 12, paddingBottom: 14, paddingHorizontal: 18, gap: 4 },
  badge: { fontSize: 16, fontWeight: '700' },
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 },
  word: rowText.wide,
  meaning: { fontSize: 22, lineHeight: 28, fontWeight: '600' },
  example: { flex: 1, fontSize: 20, lineHeight: 26, paddingTop: 6 },
  exampleTr: { fontSize: 18, lineHeight: 24 },
});
