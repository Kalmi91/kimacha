import { useWindowDimensions, View } from 'react-native';

import { FOLK_FRAME } from '@/constants/lookArt';
import { SKINS } from '@/constants/Skins';
import { ownWordArtFor, wordArtFor } from '@/data/wordArt';
import type { PcicItem } from '@/data/pcic';
import { useGrammarColors } from '@/lib/grammarColors';
import { useSkin } from '@/lib/useSkin';
import type { AnswerPictureProps } from '@/components/AnswerPicture';
import { useWideLayout } from '@/lib/useWideLayout';
import { artScale, NIGHT_MAX_WIDTH, NightWordArt } from '@/components/learn/NightWordCard';
import PlainWordArt from '@/components/learn/PlainWordArt';

// The grey that Race day's drawings bring along, day and night
const RACE_GROUND = SKINS.verseny.colors.light?.bg;

// The word's picture on the revealed answer of the looks that have word pictures: only the word's own
// picture in this look's style (never the default scene or another look's picture), and gone on a
// short screen or with a large system font. Never on the question before the answer.
// A card with a photo gets it too: its photo stands on the new-word card and under the (i), so later answers had no picture at all.
export function useAnswerArt(item: PcicItem): boolean {
  const { skin } = useSkin();
  const { height, fontScale } = useWindowDimensions();
  if (!skin.look || artScale(height, fontScale) === 0) return false;
  return !!(skin.look === 'night' ? wordArtFor(item.id) : ownWordArtFor(item.id, skin.look));
}

/** The picture for the result box of a wrong answer (AnswerFeedbackBox `picture`); null: the word has none in this look, or the screen is short. `shrink`: the
 *  card measures its room (useRetypeRowScroll), so the picture starts at full width and gives up what is missing. */
export function useWrongAnswerPicture(item: PcicItem | undefined, shrink?: number): AnswerPictureProps | null {
  const { look } = useSkin().skin;
  const g = useGrammarColors();
  const { height, fontScale } = useWindowDimensions();
  const wide = useWideLayout();
  if (!look || !item) return null;
  const source = look === 'night' ? wordArtFor(item.id) : ownWordArtFor(item.id, look);
  if (!source) return null;
  const room = wide ? 1 : artScale(height, fontScale);
  if (room === 0) return null;
  const bare = look === 'line' || look === 'folk';
  const ground = look === 'race' ? RACE_GROUND : look === 'night' ? g.extra.tabBar : bare ? undefined : g.extra.artBg ?? g.bg;
  return { source, scale: shrink === undefined ? room : 1, shrink, frame: look === 'folk' ? FOLK_FRAME : undefined, ground };
}

// A right answer's picture, under the word (a wrong one has it on top of the box: useWrongAnswerPicture).
export default function AnswerWordArt({ item }: { item: PcicItem }) {
  const { look } = useSkin().skin;
  const g = useGrammarColors();
  if (!useAnswerArt(item) || !look) return null;
  // the drawings of One line and Folk night have no box: they take more of the answer's width
  const wide = look === 'line';
  const share = wide ? 1 : look === 'folk' ? 0.8 : 0.6;
  return (
    <View testID="answer-word-art" style={[{ alignSelf: 'center', alignItems: 'center', marginTop: 10, width: `${share * 100}%` }, !wide && { maxWidth: NIGHT_MAX_WIDTH * share }]}>
      {look === 'night' ? <NightWordArt itemId={item.id} g={g} /> : <PlainWordArt itemId={item.id} look={look} width="100%" />}
    </View>
  );
}
