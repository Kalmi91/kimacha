import { Image, StyleSheet, useWindowDimensions, View } from 'react-native';
import { Text } from '@/components/KText';

import Colors from '@/constants/Colors';
import { lookArtFor } from '@/constants/lookArt';
import { TAB_HEADER_HEIGHT } from '@/constants/Theme';
import type { GrammarColors } from '@/lib/grammarColors';
import { t } from '@/lib/i18n';
import type { Lang } from '@/lib/languagePair';
import type { IntroSides } from '@/lib/learn/introCard';
import SlantFill, { CutCorner } from '@/components/SlantFill';
import SpeakButton from '@/components/SpeakButton';
import CardNote from '@/components/learn/CardNote';
import WebSoundHint from '@/components/learn/WebSoundHint';
import WordMeaning from '@/components/learn/WordMeaning';
import { artScale, NIGHT_MAX_WIDTH } from '@/components/learn/NightWordCard';
import PlainWordArt from '@/components/learn/PlainWordArt';
import { fitLookWord, rowText, wordSpeakers } from '@/components/learn/wordCardParts';
import { ownWordArtFor } from '@/data/wordArt';
import { useSkin } from '@/lib/useSkin';
import { useWideLayout } from '@/lib/useWideLayout';

type ColorScheme = (typeof Colors)['light'];

// Look B (Race day), the new-word card: the word's picture from the world of cars over a black panel with a cut corner, "New word" on a
// slanted orange tag, the word in white capitals with a slanted speaker. Short screen / large font: the picture shrinks
// and goes first. Wide window: it stands beside the panel. A word without its own drawing shows the race car at speed.

const PAD = 22;
const CORNER = 28;
const SPEAKER = 54;
const TAG_CUT = 8;

type Props = { sides: IntroSides; itemId?: string; target: Lang; colors: ColorScheme; g: GrammarColors };

export default function RaceWordCard({ sides, itemId, target, colors, g }: Props) {
  const s = t();
  const { width, height, fontScale } = useWindowDimensions();
  const column = Math.min(width, NIGHT_MAX_WIDTH) - 40;
  // the panel's own padding, the speaker and the gap
  const size = fitLookWord(sides.word, 64, column - 2 * PAD - 1.2 * SPEAKER - 10, 0.58, fontScale, 0.5);
  const say = wordSpeakers(sides, target);
  const wide = useWideLayout();
  const scale = wide ? 1 : artScale(height - TAB_HEADER_HEIGHT, fontScale);
  const art = lookArtFor('race', useSkin().mode);
  const picture = itemId && ownWordArtFor(itemId, 'race') ? itemId : undefined;
  const { panel, onPanel, panelMu } = g.extra;
  // the speaker's tones on the black panel
  const tones = { bg: onPanel, icon: panel };
  return (
    <View testID="race-word" style={[styles.wrap, wide && styles.wideWrap]}>
      {/* row-reverse on a wide window: the panel stays first in the reading and Tab order, the car stands left of it */}
      <View testID="learn-card" style={[styles.panel, { backgroundColor: panel }, wide && styles.side]}>
        <CutCorner size={CORNER} ground={g.bg} />
        <View style={styles.tag}>
          <SlantFill color={g.a} cut={TAG_CUT} height={26} />
          <Text style={[styles.tagText, { color: g.onA }]}>{s.pcic.newWord}</Text>
        </View>
        <View style={styles.row}>
          {/* capitals, except in German, where the capital letter belongs to the spelling of a noun */}
          <Text variant="word" testID="intro-word" style={[styles.word, { color: onPanel, fontSize: size, lineHeight: Math.round(size * 1.24), textTransform: target === 'de' ? 'none' : 'uppercase' }]}>{sides.word}</Text>
          <SpeakButton testID="intro-speak-word" onPress={say.word} size={SPEAKER} round tones={tones} />
        </View>
        <WordMeaning text={sides.translation} style={[styles.meaning, { color: onPanel }]} />
        <WebSoundHint texts={{ [target]: sides.word }} color={colors.warning} ground={panel} />
        <CardNote image={sides.image} colors={colors} linkColor={panelMu} />
        {sides.example && (
          <View>
            <View style={styles.row}>
              <Text testID="intro-example" style={[styles.example, { color: onPanel }]}>{sides.example.text}</Text>
              <SpeakButton testID="intro-speak-example" onPress={say.example} size={40} round tones={tones} />
            </View>
            <Text testID="intro-example-translation" style={[styles.exampleTr, { color: panelMu }]}>{sides.example.translation}</Text>
          </View>
        )}
      </View>
      {!sides.image && scale > 0 && picture && (
        <View style={[styles.art, wide && styles.side]}>
          <PlainWordArt itemId={picture} look="race" width={wide ? '100%' : column * scale} />
        </View>
      )}
      {!sides.image && scale > 0 && !picture && (
        <View testID="look-art" style={[styles.art, wide && styles.side]}>
          {/* height: 'auto' as in CardNote: on web the file's own pixel height would override the aspect ratio. */}
          <Image source={art.source} style={wide ? [styles.carWide, { aspectRatio: art.ratio }] : { width: column * scale, height: (column * scale) / art.ratio }} accessible={false} />
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  // column-reverse: the panel comes first in the reading order and the car is drawn above it
  wrap: { width: '100%', maxWidth: NIGHT_MAX_WIDTH, alignSelf: 'center', flexGrow: 1, justifyContent: 'center', flexDirection: 'column-reverse' },
  wideWrap: { flexGrow: 0, paddingTop: 16, maxWidth: 2 * NIGHT_MAX_WIDTH + 20, flexDirection: 'row-reverse', alignItems: 'flex-end', gap: 20 },
  side: { flex: 1, maxWidth: NIGHT_MAX_WIDTH },
  art: { alignItems: 'center', marginBottom: 8 },
  carWide: { width: '100%', height: 'auto' },
  panel: { paddingTop: 16, paddingBottom: 22, paddingHorizontal: PAD, gap: 4 },
  tag: { alignSelf: 'flex-start', paddingVertical: 2, paddingHorizontal: 16 },
  tagText: { fontSize: 16, lineHeight: 20, fontWeight: '700' },
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 },
  word: rowText.wide,
  meaning: { fontSize: 22, lineHeight: 28, fontWeight: '600' },
  example: { flex: 1, fontSize: 20, lineHeight: 26, paddingTop: 6 },
  exampleTr: { fontSize: 18, lineHeight: 24, paddingRight: CORNER },
});
