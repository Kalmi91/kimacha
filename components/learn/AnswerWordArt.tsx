import { useWindowDimensions, View } from 'react-native';

import { ownWordArtFor, wordArtFor } from '@/data/wordArt';
import type { PcicItem } from '@/data/pcic';
import { useGrammarColors } from '@/lib/grammarColors';
import { useSkin } from '@/lib/useSkin';
import { artScale, NIGHT_MAX_WIDTH, NightWordArt } from '@/components/learn/NightWordCard';
import PlainWordArt from '@/components/learn/PlainWordArt';

// The word's picture on the revealed answer of the looks that have word pictures (Race day and Folk night have none yet): only the word's own
// picture in this look's style (never the default scene or another look's picture), not on a card with a photo, and gone on a
// short screen or with a large system font. Never on the question before the answer.
export function useAnswerArt(item: PcicItem): boolean {
  const { skin } = useSkin();
  const { height, fontScale } = useWindowDimensions();
  if (!skin.look || skin.look === 'race' || skin.look === 'folk' || item.image || artScale(height, fontScale) === 0) return false;
  return !!(skin.look === 'night' ? wordArtFor(item.id) : ownWordArtFor(item.id, skin.look));
}

// `small`: a wrong answer has more lines above the picture, so it takes less room there.
export default function AnswerWordArt({ item, small }: { item: PcicItem; small?: boolean }) {
  const { look } = useSkin().skin;
  const g = useGrammarColors();
  if (!useAnswerArt(item) || !look || look === 'race' || look === 'folk') return null;
  // One line's drawing has no box: it takes the whole width of the answer
  const wide = look === 'line';
  const share = (wide ? 1 : 0.6) * (small ? 0.65 : 1);
  return (
    <View testID="answer-word-art" style={[{ alignSelf: 'center', alignItems: 'center', marginTop: 10, width: `${share * 100}%` }, !wide && { maxWidth: NIGHT_MAX_WIDTH * share }]}>
      {look === 'night' ? <NightWordArt itemId={item.id} g={g} /> : <PlainWordArt itemId={item.id} look={look} width="100%" />}
    </View>
  );
}
