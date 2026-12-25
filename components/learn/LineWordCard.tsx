import { Image, StyleSheet, useWindowDimensions, View } from 'react-native';
import { Text } from '@/components/KText';

import Colors from '@/constants/Colors';
import { LOOK_ART } from '@/constants/lookArt';
import { TAB_HEADER_HEIGHT } from '@/constants/Theme';
import { ownWordArtFor, wordArtFor } from '@/data/wordArt';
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
import { fitLookWord, wordSpeakers } from '@/components/learn/wordCardParts';
import { useWideLayout } from '@/lib/useWideLayout';

type ColorScheme = (typeof Colors)['light'];

// Look H (One line), the new-word card: no frame, the one-line cat from edge to edge of the screen, the word very large
// under it, one round black speaker beside the example. A word with its own picture shows that instead of the cat; one drawn
// in this look's style stands like the cat, without a box.
// Short screen / large font: the picture goes first.

// In the cat drawing (390 x 270) the line leaves both edges at y = 244, in a word's own drawing (348 x 180) at y = 156, with a
// stroke of 4: plain Views carry it on to the screen's edges.
function LineArt({ g, itemId }: { g: GrammarColors; itemId?: string }) {
  const { width, height, fontScale } = useWindowDimensions();
  const wide = useWideLayout();
  // on a phone this look has the largest word and an example speaker under the picture: 56 more keeps the example above the buttons
  // a laptop window is low: a slightly smaller picture keeps the word and the buttons on the screen
  const scale = wide ? (height >= 800 ? 1 : height >= 560 ? 0.7 : 0) : artScale(itemId && wordArtFor(itemId) ? height : height - TAB_HEADER_HEIGHT - 56, fontScale);
  if (scale === 0) return null;
  const own = itemId ? ownWordArtFor(itemId, 'line') : undefined;
  if (!own && itemId && wordArtFor(itemId)) {
    // inside the text column's padding
    return <PlainWordArt itemId={itemId} look="line" width={(Math.min(width, NIGHT_MAX_WIDTH) - 56) * scale} />;
  }
  const art = own ? { source: own, w: 348, h: 180, ground: 156 } : { source: LOOK_ART.line.source, w: 390, h: 390 / LOOK_ART.line.ratio, ground: 244 };
  const w = Math.min(width, NIGHT_MAX_WIDTH) * scale;
  const h = (w * art.h) / art.w;
  const stroke = (4 * w) / art.w;
  const rest = { flex: 1, height: stroke, marginTop: (w * art.ground) / art.w - stroke / 2, backgroundColor: g.b };
  return (
    <View testID={own ? 'word-art' : 'look-art'} style={[styles.artRow, { height: h }]}>
      <View style={rest} />
      <Image source={art.source} style={{ width: w, height: h }} resizeMode="stretch" accessible={false} />
      <View style={rest} />
    </View>
  );
}

type Props = { sides: IntroSides; itemId?: string; target: Lang; colors: ColorScheme; g: GrammarColors };

export default function LineWordCard({ sides, itemId, target, colors, g }: Props) {
  const s = t();
  const { width, fontScale } = useWindowDimensions();
  // the text column (padding 28) minus the word's own speaker
  const size = fitLookWord(sides.word, 78, Math.min(width, NIGHT_MAX_WIDTH) - 56 - 52, 0.54, fontScale, 0.52);
  const say = wordSpeakers(sides, target);
  const wide = useWideLayout();
  return (
    <View testID="line-word" style={[styles.wrap, wide && styles.wideWrap]}>
      {!sides.image && <LineArt g={g} itemId={itemId} />}
      <View testID="learn-card" style={styles.text} accessibilityLabel={s.pcic.newBadge}>
        <View style={styles.wordRow}>
          <Text variant="word" testID="intro-word" accessibilityLabel={`${s.pcic.newWord}: ${sides.word}`} style={[styles.word, { color: g.ink, fontSize: size, lineHeight: Math.round(size * 1.2) }]}>{sides.word}</Text>
          <SpeakButton testID="intro-speak-word" onPress={say.word} size={44} round tones={{ bg: 'transparent', icon: g.ink }} />
        </View>
        <WordMeaning text={sides.translation} style={[styles.meaning, { color: g.mu }]} />
        <WebSoundHint langs={[target]} color={colors.warning} />
        <CardNote image={sides.image} colors={colors} />
        {sides.example && (
          <View style={styles.exampleRow}>
            <SpeakButton testID="intro-speak-example" onPress={say.example} size={52} round tones={{ bg: g.a, icon: g.onA }} />
            <View style={styles.exampleText}>
              <Text testID="intro-example" style={[styles.example, { color: g.ink }]}>{sides.example.text}</Text>
              <Text testID="intro-example-translation" style={[styles.exampleTr, { color: g.mu }]}>{sides.example.translation}</Text>
            </View>
          </View>
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { width: '100%', flexGrow: 1, justifyContent: 'center' },
  wideWrap: { flexGrow: 0, paddingTop: 16 },
  artRow: { flexDirection: 'row', alignSelf: 'stretch' },
  text: { width: '100%', maxWidth: NIGHT_MAX_WIDTH, alignSelf: 'center', paddingHorizontal: 28, paddingTop: 18 },
  wordRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  word: { flexShrink: 1, letterSpacing: -1 },
  meaning: { fontSize: 23, lineHeight: 32 },
  exampleRow: { flexDirection: 'row', alignItems: 'center', gap: 16, paddingTop: 22 },
  exampleText: { flex: 1 },
  example: { fontSize: 21, lineHeight: 27 },
  exampleTr: { fontSize: 18, lineHeight: 24 },
});
