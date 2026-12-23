import { Image, StyleSheet, useWindowDimensions, View } from 'react-native';
import { Text } from '@/components/KText';

import Colors from '@/constants/Colors';
import { TAB_HEADER_HEIGHT } from '@/constants/Theme';
import { DEFAULT_SCENE, wordArtFor } from '@/data/wordArt';
import type { GrammarColors } from '@/lib/grammarColors';
import { t } from '@/lib/i18n';
import type { Lang } from '@/lib/languagePair';
import type { IntroSides } from '@/lib/learn/introCard';
import SpeakButton from '@/components/SpeakButton';
import CardNote from '@/components/learn/CardNote';
import WebSoundHint from '@/components/learn/WebSoundHint';
import { wordSpeakers } from '@/components/learn/wordCardParts';
import { useWideLayout } from '@/lib/useWideLayout';

type ColorScheme = (typeof Colors)['light'];

// Look E (Rooftop night), the new-word card of the night skin only: a picture box above the card, the card with the
// meaning and the "New word" badge on top, the word big in the accent with a round speaker button, the example below.
// The picture is never on a question before the answer: this card is only the A1 beginner card of a word shown for the first time.
// Short screen / large system font: the picture box shrinks first and goes away; the word and the buttons never.
const BOX_RATIO = 348 / 180;
// Wide window (web, tablet): the picture box and the word card together stay phone-wide, centered.
export const NIGHT_MAX_WIDTH = 440;

/** How much of the full picture box width fits: 1 = full, 0 = the box goes away. */
export function artScale(windowHeight: number, fontScale: number): number {
  let step = windowHeight >= 800 ? 0 : windowHeight >= 740 ? 1 : windowHeight >= 660 ? 2 : 3;
  if (fontScale > 1.15) step += 1;
  if (fontScale > 1.5) step += 1;
  return [1, 0.75, 0.55, 0][Math.min(step, 3)];
}

/** The word's font size: 44 for a short word, smaller by the longest word in it so that a long word never runs out of the card; several long variants ("a / b / c") at most 30, so that the example stays above the buttons. */
export function wordSize(word: string): number {
  const longest = Math.max(...word.split(/\s+/).map((w) => w.length));
  const size = longest <= 8 ? 44 : longest <= 11 ? 36 : longest <= 14 ? 30 : 25;
  return word.length > 24 ? Math.min(size, 30) : size;
}

/** The whole text in one line while that stays at least 0.6 of 44 (the article never stands alone); otherwise wordSize, made smaller where the longest word would still break in the middle: narrow window or large system font (RN scales the size by fontScale). */
export function fitWordSize(word: string, windowWidth: number, fontScale: number): number {
  const longest = Math.max(...word.split(/\s+/).map((w) => w.length));
  // Card width minus the content padding, the card's padding and border, the gap and the speaker button.
  const room = Math.min(windowWidth - 40, NIGHT_MAX_WIDTH) - 106;
  if (/\s/.test(word)) {
    const whole = Math.min(word.length > 24 ? 30 : 44, Math.floor(room / (word.length * 0.6 * fontScale)));
    if (whole >= 0.6 * 44) return whole;
  }
  return Math.min(wordSize(word), Math.floor(room / (longest * 0.6 * fontScale)));
}

export function NightWordArt({ itemId, g }: { itemId?: string; g: GrammarColors }) {
  const { height, fontScale } = useWindowDimensions();
  const wide = useWideLayout();
  // beside the card (wide window) the box does not take the card's height
  const scale = wide && height >= 560 ? 1 : artScale(height - TAB_HEADER_HEIGHT, fontScale);
  if (scale === 0) return null;
  const source = (itemId ? wordArtFor(itemId) : undefined) ?? DEFAULT_SCENE;
  return (
    <View
      testID="word-art"
      style={[styles.artBox, { width: `${scale * 100}%`, borderColor: g.border, backgroundColor: g.extra.tabBar ?? g.bg }]}
    >
      {/* height: 'auto' as in CardNote: on web the file's own pixel height would override the aspect ratio. */}
      <Image source={source} style={styles.art} resizeMode="cover" accessible={false} />
    </View>
  );
}

type Props = {
  sides: IntroSides;
  itemId?: string;
  target: Lang;
  colors: ColorScheme;
  g: GrammarColors;
};

export default function NightWordCard({ sides, itemId, target, colors, g }: Props) {
  const s = t();
  const say = wordSpeakers(sides, target);
  const { width, fontScale } = useWindowDimensions();
  const size = fitWordSize(sides.word, width, fontScale);
  const wide = useWideLayout();
  const speakBtn = (testID: string, onPress: () => void) => <SpeakButton testID={testID} onPress={onPress} size={54} round fill="b" />;
  return (
    <View testID="night-word" style={[styles.wrap, wide && styles.wideWrap]}>
      {!sides.image && (wide ? <View style={styles.side}><NightWordArt itemId={itemId} g={g} /></View> : <NightWordArt itemId={itemId} g={g} />)}
      <View testID="learn-card" style={[styles.card, wide && styles.side, { backgroundColor: g.paper, borderColor: g.b }]}>
        <View style={styles.topRow}>
          <Text testID="intro-translation" style={[styles.meaning, { color: g.mu }]}>{sides.translation}</Text>
          <Text style={[styles.badge, { color: g.b, borderColor: g.b }]}>{s.pcic.newBadge}</Text>
        </View>
        <View style={styles.wordRow}>
          <Text testID="intro-word" style={[styles.word, { color: g.a, fontSize: size, lineHeight: Math.round(size * 1.18) }]}>{sides.word}</Text>
          {speakBtn('intro-speak-word', say.word)}
        </View>
        <WebSoundHint langs={[target]} color={colors.warning} />
        <CardNote image={sides.image} colors={colors} />
        {sides.example && (
          <View style={styles.exampleBlock}>
            <View style={styles.exampleRow}>
              <Text testID="intro-example" style={[styles.example, { color: g.text }]}>{sides.example.text}</Text>
              {speakBtn('intro-speak-example', say.example)}
            </View>
            <Text testID="intro-example-translation" style={[styles.exampleTr, { color: g.mu }]}>{sides.example.translation}</Text>
          </View>
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { width: '100%', maxWidth: NIGHT_MAX_WIDTH, alignSelf: 'center', alignItems: 'center', gap: 14 },
  wideWrap: { paddingTop: 16, maxWidth: 2 * NIGHT_MAX_WIDTH + 20, flexDirection: 'row', justifyContent: 'center', gap: 20 },
  side: { flex: 1, maxWidth: NIGHT_MAX_WIDTH },
  artBox: { alignSelf: 'center', borderWidth: 1, borderRadius: 16, overflow: 'hidden' },
  art: { width: '100%', height: 'auto', aspectRatio: BOX_RATIO },
  card: { width: '100%', borderWidth: 1, borderRadius: 16, paddingVertical: 18, paddingHorizontal: 20, gap: 8 },
  topRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  meaning: { fontSize: 20, flexShrink: 1 },
  badge: { borderWidth: 1, borderRadius: 12, paddingHorizontal: 11, paddingVertical: 3, fontSize: 15, fontWeight: '600', overflow: 'hidden' },
  wordRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 },
  word: { fontWeight: '600', flexShrink: 1 },
  exampleBlock: { marginTop: 6, gap: 2 },
  exampleRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 },
  example: { fontSize: 18, lineHeight: 26, fontWeight: '600', flexShrink: 1 },
  exampleTr: { fontSize: 16, lineHeight: 22 },
});
