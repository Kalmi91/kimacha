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

// Look D (Sweet), the new-word card: a white card with scalloped top and bottom, a lilac "New word" badge, the word in the
// handwritten font with a round pink speaker, the teacup (or the word's own picture) under the card. Short screen /
// large font: the picture goes first.

// Half circles of the paper colour along an edge (there is no SVG in the app).
const SCALLOPS = 14;
function Scallops({ color, top }: { color: string; top?: boolean }) {
  return (
    <View style={styles.scallops}>
      {Array.from({ length: SCALLOPS }, (_, i) => (
        <View key={i} style={[styles.bump, top ? styles.bumpTop : styles.bumpBottom, { backgroundColor: color }]} />
      ))}
    </View>
  );
}

type Props = { sides: IntroSides; itemId?: string; target: Lang; colors: ColorScheme; g: GrammarColors };

export default function SweetWordCard({ sides, itemId, target, colors, g }: Props) {
  const s = t();
  const { width, height, fontScale } = useWindowDimensions();
  // the card (page padding 40, own padding 40) minus the speaker, the gap and the word's own padding
  const size = fitLookWord(sides.word, 54, Math.min(width, NIGHT_MAX_WIDTH) - 80 - 62 - 16, 0.55, fontScale);
  const say = wordSpeakers(sides, target);
  const wide = useWideLayout();
  const cup = lookArtFor('sweet', useSkin().mode);
  const art = itemId && ownWordArtFor(itemId, 'sweet') ? itemId : undefined;
  // beside the card (wide window) the cup is bigger and does not take the card's height
  // a word picture takes more height than the cup: at most three quarters, so that all of it is above the buttons
  const scale = wide ? 1.5 : Math.min(artScale(height - TAB_HEADER_HEIGHT, fontScale), art ? 0.75 : 1);
  // "feliz / contento" stands in two tall lines: a smaller picture stays above the buttons
  const share = sides.word.includes(' / ') ? 0.72 : 1;
  return (
    <View testID="sweet-word" style={[styles.wrap, wide && styles.wideWrap]}>
      <View style={[styles.cardBlock, wide && styles.side]}>
        <Scallops color={g.paper} top />
        <View testID="learn-card" style={[styles.card, { backgroundColor: g.paper }]}>
          <Text style={[styles.badge, { backgroundColor: g.c, color: g.ink }]}>{s.pcic.newWord}</Text>
          <View style={styles.row}>
            <Text variant="word" testID="intro-word" style={[styles.word, { color: g.a, fontSize: size, lineHeight: Math.ceil(size * 1.76), paddingHorizontal: Math.ceil(size * 0.15) }]}>{sides.word}</Text>
            <SpeakButton testID="intro-speak-word" onPress={say.word} size={52} round tones={{ bg: g.bg, icon: g.a }} />
          </View>
          <WordMeaning text={sides.translation} style={[styles.meaning, { color: g.mu }]} />
          <WebSoundHint texts={{ [target]: sides.word }} color={colors.warning} />
          <CardNote image={sides.image} colors={colors} />
          {sides.example && (
            <>
              <View style={styles.row}>
                <Text testID="intro-example" style={[styles.example, { color: g.ink }]}>{sides.example.text}</Text>
                <SpeakButton testID="intro-speak-example" onPress={say.example} size={40} round tones={{ bg: g.bg, icon: g.a }} />
              </View>
              <Text testID="intro-example-translation" style={[styles.exampleTr, { color: g.mu }]}>{sides.example.translation}</Text>
            </>
          )}
        </View>
        <Scallops color={g.paper} />
      </View>
      {!sides.image && scale > 0 && art && (
        <View style={wide ? [styles.side, styles.cup] : styles.picture}>
          <PlainWordArt itemId={art} look="sweet" width={wide ? '100%' : (Math.min(width, NIGHT_MAX_WIDTH) - 40) * scale * share} />
        </View>
      )}
      {!sides.image && scale > 0 && !art && (
        <View testID="look-art" style={wide && [styles.side, styles.cup]}>
          <Image source={cup.source} style={{ width: 210 * scale, height: (210 * scale) / cup.ratio }} accessible={false} />
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { width: '100%', maxWidth: NIGHT_MAX_WIDTH, alignSelf: 'center', alignItems: 'center', flexGrow: 1, justifyContent: 'center', gap: 14 },
  // row-reverse: the cup stands left of the card, the card stays first in the reading and Tab order
  wideWrap: { flexGrow: 0, paddingTop: 16, maxWidth: 2 * NIGHT_MAX_WIDTH + 20, flexDirection: 'row-reverse', justifyContent: 'center', gap: 20 },
  side: { flex: 1, maxWidth: NIGHT_MAX_WIDTH },
  cup: { alignItems: 'center' },
  picture: { width: '100%' },
  cardBlock: { width: '100%' },
  scallops: { flexDirection: 'row', width: '100%' },
  bump: { flex: 1, height: 12 },
  bumpTop: { borderTopLeftRadius: 999, borderTopRightRadius: 999 },
  bumpBottom: { borderBottomLeftRadius: 999, borderBottomRightRadius: 999 },
  card: { width: '100%', paddingVertical: 10, paddingHorizontal: 20, alignItems: 'center', gap: 6 },
  badge: { borderRadius: 14, overflow: 'hidden', paddingHorizontal: 14, paddingVertical: 4, fontSize: 15, fontWeight: '700' },
  meaning: { fontSize: 20, fontWeight: '600', textAlign: 'center' },
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 10 },
  word: { ...rowText.centered, textAlign: 'center' },
  example: { ...rowText.centered, fontSize: 20, lineHeight: 26, fontWeight: '700', textAlign: 'center' },
  exampleTr: { fontSize: 16, lineHeight: 22, textAlign: 'center' },
});
