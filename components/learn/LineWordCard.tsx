import { Image, StyleSheet, useWindowDimensions, View } from 'react-native';
import { Text } from '@/components/KText';

import Colors from '@/constants/Colors';
import { LOOK_ART } from '@/constants/lookArt';
import type { GrammarColors } from '@/lib/grammarColors';
import { t } from '@/lib/i18n';
import type { Lang } from '@/lib/languagePair';
import type { IntroSides } from '@/lib/learn/introCard';
import { hasWordArt } from '@/data/wordArt';
import SpeakButton from '@/components/SpeakButton';
import CardNote from '@/components/learn/CardNote';
import WebSoundHint from '@/components/learn/WebSoundHint';
import { artScale, NIGHT_MAX_WIDTH, NightWordArt } from '@/components/learn/NightWordCard';
import { fitLookWord, wordSpeakers } from '@/components/learn/wordCardParts';
import { useWideLayout } from '@/lib/useWideLayout';

type ColorScheme = (typeof Colors)['light'];

// Look H (One line), the new-word card: no frame, the one-line cat from edge to edge of the screen, the word very large
// under it, one round black speaker beside the example. A word with its own picture shows that instead of the cat. Short screen / large font: the picture goes first.

// In the drawing (390 x 270) the line leaves both edges at y = 244 with a stroke of 4: plain Views carry it on to the screen's edges.
function LineArt({ g }: { g: GrammarColors }) {
  const { width, height, fontScale } = useWindowDimensions();
  const wide = useWideLayout();
  // a laptop window is low: a slightly smaller picture keeps the word and the buttons on the screen
  const scale = wide ? (height >= 800 ? 1 : height >= 560 ? 0.7 : 0) : artScale(height, fontScale);
  if (scale === 0) return null;
  const art = LOOK_ART.line;
  const w = Math.min(width, NIGHT_MAX_WIDTH) * scale;
  const h = w / art.ratio;
  const stroke = (4 * w) / 390;
  const rest = { flex: 1, height: stroke, marginTop: (h * 244) / 270 - stroke / 2, backgroundColor: g.b };
  return (
    <View testID="look-art" style={[styles.artRow, { height: h }]}>
      <View style={rest} />
      <Image source={art.source} style={{ width: w, height: h }} resizeMode="stretch" accessible={false} />
      <View style={rest} />
    </View>
  );
}

type Props = { sides: IntroSides; itemId?: string; target: Lang; colors: ColorScheme; g: GrammarColors };

export default function LineWordCard({ sides, itemId, target, colors, g }: Props) {
  const s = t();
  const { width, height, fontScale } = useWindowDimensions();
  // the text column (padding 28) minus the word's own speaker
  const size = fitLookWord(sides.word, 78, Math.min(width, NIGHT_MAX_WIDTH) - 56 - 52, 0.54, fontScale, 0.52);
  const say = wordSpeakers(sides, target);
  const wide = useWideLayout();
  return (
    <View testID="line-word" style={[styles.wrap, wide && styles.wideWrap]}>
      {!sides.image && (hasWordArt(itemId) ? <View style={[styles.wordArt, wide && height < 800 && styles.lowWordArt]}><NightWordArt itemId={itemId} g={g} /></View> : <LineArt g={g} />)}
      <View testID="learn-card" style={styles.text} accessibilityLabel={s.pcic.newBadge}>
        <View style={styles.wordRow}>
          <Text variant="word" testID="intro-word" accessibilityLabel={`${s.pcic.newWord}: ${sides.word}`} style={[styles.word, { color: g.ink, fontSize: size, lineHeight: Math.round(size * 1.2) }]}>{sides.word}</Text>
          <SpeakButton testID="intro-speak-word" onPress={say.word} size={44} round tones={{ bg: 'transparent', icon: g.ink }} />
        </View>
        <Text testID="intro-translation" style={[styles.meaning, { color: g.mu }]}>{sides.translation}</Text>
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
  wordArt: { width: '100%', maxWidth: NIGHT_MAX_WIDTH, alignSelf: 'center', paddingHorizontal: 28 },
  // a laptop window is low, as at the cat
  lowWordArt: { maxWidth: NIGHT_MAX_WIDTH * 0.7 },
  text: { width: '100%', maxWidth: NIGHT_MAX_WIDTH, alignSelf: 'center', paddingHorizontal: 28, paddingTop: 18 },
  wordRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  word: { flexShrink: 1, letterSpacing: -1 },
  meaning: { fontSize: 23, lineHeight: 32 },
  exampleRow: { flexDirection: 'row', alignItems: 'center', gap: 16, paddingTop: 22 },
  exampleText: { flex: 1 },
  example: { fontSize: 21, lineHeight: 27 },
  exampleTr: { fontSize: 18, lineHeight: 24 },
});
