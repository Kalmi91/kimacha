import { useWindowDimensions, View } from 'react-native';

import { wordArtFor } from '@/data/wordArt';
import type { PcicItem } from '@/data/pcic';
import { useGrammarColors } from '@/lib/grammarColors';
import { useSkin } from '@/lib/useSkin';
import { artScale, NIGHT_MAX_WIDTH, NightWordArt } from '@/components/learn/NightWordCard';

// The word's picture on the revealed answer of the night skin: only the word's own picture (never the default scene), not on a
// card with a photo, and gone on a short screen or with a large system font. Never on the question before the answer.
export function useAnswerArt(item: PcicItem): boolean {
  const { skin } = useSkin();
  const { height, fontScale } = useWindowDimensions();
  return skin.id === 'night' && !item.image && artScale(height, fontScale) !== 0 && !!wordArtFor(item.id);
}

export default function AnswerWordArt({ item }: { item: PcicItem }) {
  const g = useGrammarColors();
  if (!useAnswerArt(item)) return null;
  return (
    <View style={{ width: '60%', maxWidth: NIGHT_MAX_WIDTH * 0.6, alignSelf: 'center', alignItems: 'center', marginTop: 10 }}>
      <NightWordArt itemId={item.id} g={g} />
    </View>
  );
}
