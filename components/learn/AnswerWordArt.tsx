import { useWindowDimensions, View } from 'react-native';

import { ownWordArtFor, wordArtFor } from '@/data/wordArt';
import type { PcicItem } from '@/data/pcic';
import { useGrammarColors } from '@/lib/grammarColors';
import { useSkin } from '@/lib/useSkin';
import { artScale, NIGHT_MAX_WIDTH, NightWordArt } from '@/components/learn/NightWordCard';
import PlainWordArt from '@/components/learn/PlainWordArt';

// The word's picture on the revealed answer of the four looks: only the word's own picture (never the default scene), not on a
// card with a photo, and gone on a short screen or with a large system font. Never on the question before the answer.
export function useAnswerArt(item: PcicItem): boolean {
  const { skin } = useSkin();
  const { height, fontScale } = useWindowDimensions();
  return !!skin.look && !item.image && artScale(height, fontScale) !== 0 && !!wordArtFor(item.id);
}

export default function AnswerWordArt({ item }: { item: PcicItem }) {
  const { look } = useSkin().skin;
  const g = useGrammarColors();
  if (!useAnswerArt(item) || !look) return null;
  // One line's own drawing has no box: it takes the whole width of the answer
  const wide = look === 'line' && !!ownWordArtFor(item.id, 'line');
  return (
    <View style={[{ alignSelf: 'center', alignItems: 'center', marginTop: 10 }, wide ? { width: '100%' } : { width: '60%', maxWidth: NIGHT_MAX_WIDTH * 0.6 }]}>
      {look === 'night' ? <NightWordArt itemId={item.id} g={g} /> : <PlainWordArt itemId={item.id} look={look} width="100%" />}
    </View>
  );
}
