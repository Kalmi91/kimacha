import { Image, StyleSheet, useWindowDimensions, View } from 'react-native';
import { Text } from '@/components/KText';

import Colors from '@/constants/Colors';
import { LOOK_ART } from '@/constants/lookArt';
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
import { useWideLayout } from '@/lib/useWideLayout';

type ColorScheme = (typeof Colors)['light'];

// Look C (Folk night), the new-word card: the word large in cream on the dark green ground, no box, a garland of
// embroidered flowers above it and the same one mirrored below. The word's own picture, when this look has one, stands in the
// place of the garland above. Short screen / large font: garlands and picture shrink and go first. Nothing below in a wide
// window, nor under a picture and an example sentence: together they would run under the buttons.

const SPEAKER = 52;

type Props = { sides: IntroSides; itemId?: string; target: Lang; colors: ColorScheme; g: GrammarColors };

export default function FolkWordCard({ sides, itemId, target, colors, g }: Props) {
  const s = t();
  const { width, height, fontScale } = useWindowDimensions();
  const column = Math.min(width, NIGHT_MAX_WIDTH) - 40;
  const size = fitLookWord(sides.word, 64, column - SPEAKER - 12, 0.6, fontScale, 0.54);
  const say = wordSpeakers(sides, target);
  const wide = useWideLayout();
  // a laptop window is wide but low: one smaller garland keeps the buttons in view
  const scale = wide ? 0.6 : artScale(height - TAB_HEADER_HEIGHT, fontScale);
  const art = itemId && ownWordArtFor(itemId, 'folk') ? itemId : undefined;
  const tones = { bg: g.b, icon: g.onB };
  const garland = (id: string, below?: boolean) =>
    scale > 0 && (
      // the full width holds the place, so that a shrunk garland stays in the middle
      <View testID={id} style={styles.garland}>
        <Image source={LOOK_ART.folk.source} style={[styles.flowers, { width: `${scale * 100}%`, aspectRatio: LOOK_ART.folk.ratio }, below && styles.below]} accessible={false} />
      </View>
    );
  return (
    <View testID="folk-word" style={[styles.wrap, wide && styles.wideWrap]}>
      {!sides.image && (art ? scale > 0 && <PlainWordArt itemId={art} look="folk" width={`${scale * 100}%`} /> : garland('look-art'))}
      <View testID="learn-card" style={styles.card}>
        <Text style={[styles.badge, { backgroundColor: g.b, color: g.onB }]}>{s.pcic.newWord}</Text>
        <View style={styles.row}>
          <Text variant="word" testID="intro-word" style={[styles.word, { color: g.ink, fontSize: size, lineHeight: Math.round(size * 1.24) }]}>{sides.word}</Text>
          <SpeakButton testID="intro-speak-word" onPress={say.word} size={SPEAKER} round tones={tones} />
        </View>
        <WordMeaning text={sides.translation} style={[styles.meaning, { color: g.mu }]} />
        <WebSoundHint texts={{ [target]: sides.word }} color={colors.warning} />
        <CardNote image={sides.image} colors={colors} />
        {sides.example && (
          <>
            <View style={styles.row}>
              <Text testID="intro-example" style={[styles.example, { color: g.ink }]}>{sides.example.text}</Text>
              <SpeakButton testID="intro-speak-example" onPress={say.example} size={40} round tones={tones} />
            </View>
            <Text testID="intro-example-translation" style={[styles.exampleTr, { color: g.mu }]}>{sides.example.translation}</Text>
          </>
        )}
      </View>
      {!wide && !(art && sides.example) && garland('look-art-below', true)}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { width: '100%', maxWidth: NIGHT_MAX_WIDTH, alignSelf: 'center', flexGrow: 1, justifyContent: 'center', gap: 12 },
  wideWrap: { flexGrow: 0, paddingTop: 16, maxWidth: 560 },
  garland: { width: '100%', alignItems: 'center' },
  // height: 'auto' as in CardNote: on web the file's own pixel height would override the aspect ratio.
  flowers: { height: 'auto' },
  below: { transform: [{ scaleY: -1 }] },
  card: { width: '100%', alignItems: 'center', gap: 6 },
  badge: { borderRadius: 14, overflow: 'hidden', paddingHorizontal: 14, paddingVertical: 4, fontSize: 15, fontWeight: '700' },
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 12 },
  word: { ...rowText.centered, textAlign: 'center' },
  meaning: { fontSize: 20, textAlign: 'center' },
  example: { ...rowText.centered, fontSize: 20, lineHeight: 26, fontWeight: '700', textAlign: 'center' },
  exampleTr: { fontSize: 17, lineHeight: 23, textAlign: 'center' },
});
