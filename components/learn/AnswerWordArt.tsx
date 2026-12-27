import { useWindowDimensions, View } from 'react-native';

import { FOLK_FRAME } from '@/constants/lookArt';
import { ownWordArtFor, wordArtFor } from '@/data/wordArt';
import type { PcicItem } from '@/data/pcic';
import { useGrammarColors } from '@/lib/grammarColors';
import { useSkin } from '@/lib/useSkin';
import type { AnswerPictureProps } from '@/components/AnswerPicture';
import { useWideLayout } from '@/lib/useWideLayout';
import { artScale, NIGHT_MAX_WIDTH, NightWordArt } from '@/components/learn/NightWordCard';
import PlainWordArt from '@/components/learn/PlainWordArt';

// The word's picture on the revealed answer of the looks that have word pictures (Race day has none yet): only the word's own
// picture in this look's style (never the default scene or another look's picture), not on a card with a photo, and gone on a
// short screen or with a large system font. Never on the question before the answer.
export function useAnswerArt(item: PcicItem): boolean {
  const { skin } = useSkin();
  const { height, fontScale } = useWindowDimensions();
  if (!skin.look || skin.look === 'race' || item.image || artScale(height, fontScale) === 0) return false;
  return !!(skin.look === 'night' ? wordArtFor(item.id) : ownWordArtFor(item.id, skin.look));
}

/** The picture for the result box of a wrong answer (AnswerFeedbackBox `picture`); null: the word has none in this look, or the screen is short. `shrink`: the
 *  card measures its room (useRetypeRowScroll), so the picture starts at full width and gives up what is missing. */
export function useWrongAnswerPicture(item: PcicItem | undefined, shrink?: number): AnswerPictureProps | null {
  const { look } = useSkin().skin;
  const g = useGrammarColors();
  const { height, fontScale } = useWindowDimensions();
  const wide = useWideLayout();
  if (!look || !item || item.image || look === 'race') return null;
  const source = look === 'night' ? wordArtFor(item.id) : ownWordArtFor(item.id, look);
  if (!source) return null;
  const room = wide ? 1 : artScale(height, fontScale);
  if (room === 0) return null;
  return { source, scale: shrink === undefined ? room : 1, shrink, frame: look === 'folk' ? FOLK_FRAME : undefined, ground: look === 'night' ? g.extra.tabBar : look === 'line' || look === 'folk' ? undefined : g.extra.artBg ?? g.bg };
}

// A right answer's picture, under the word (a wrong one has it on top of the box: useWrongAnswerPicture).
export default function AnswerWordArt({ item }: { item: PcicItem }) {
  const { look } = useSkin().skin;
  const g = useGrammarColors();
  if (!useAnswerArt(item) || !look || look === 'race') return null;
  // the drawings of One line and Folk night have no box: they take more of the answer's width
  const wide = look === 'line';
  const share = wide ? 1 : look === 'folk' ? 0.8 : 0.6;
  return (
    <View testID="answer-word-art" style={[{ alignSelf: 'center', alignItems: 'center', marginTop: 10, width: `${share * 100}%` }, !wide && { maxWidth: NIGHT_MAX_WIDTH * share }]}>
      {look === 'night' ? <NightWordArt itemId={item.id} g={g} /> : <PlainWordArt itemId={item.id} look={look} width="100%" />}
    </View>
  );
}
