import { useWindowDimensions, View } from 'react-native';

import { hasWordArt } from '@/data/wordArt';
import { levelOfItem, type PcicItem } from '@/data/pcic';
import { useGrammarColors } from '@/lib/grammarColors';
import { useSkin } from '@/lib/useSkin';
import { artScale, NIGHT_MAX_WIDTH, NightWordArt } from '@/components/learn/NightWordCard';

// The word's picture on the revealed answer (A1 in every skin, A2 in the night skin): only the word's own picture (never the default scene), not on a
// card with a photo, and gone on a short screen or with a large system font. Never on the question before the answer.
export function useAnswerArt(item: PcicItem): boolean {
  const { skin } = useSkin();
  const { height, fontScale } = useWindowDimensions();
  return !item.image && artScale(height, fontScale) !== 0 && hasWordArt(item.id) && (skin.id === 'night' || levelOfItem(item.id) === 'A1');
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

// The word's own picture inside the A1 word cards (the old skins' new-word card, the next-day recall card). `hidden`: the card has a photo.
export function CardWordArt({ itemId, hidden }: { itemId?: string; hidden: boolean }) {
  const g = useGrammarColors();
  if (hidden || !hasWordArt(itemId)) return null;
  return (
    <View style={{ width: '100%', maxWidth: 320, alignSelf: 'center', marginTop: 8, marginBottom: 4 }}>
      <NightWordArt itemId={itemId} g={g} />
    </View>
  );
}
