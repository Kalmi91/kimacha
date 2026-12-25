// The little picture of each look: the night scene (E), the one-line cat (H), the teacup (D), the radio shelf (A).
// Only the picture of the look on screen is mounted (the picker mounts all four while its step is open).
import type { ImageSourcePropType } from 'react-native';

import type { Skin, SkinMode } from '@/constants/Skins';
import { DEFAULT_SCENE } from '@/data/wordArt';

// ratio = width / height of the drawing.
export const LOOK_ART: Record<NonNullable<Skin['look']>, { source: ImageSourcePropType; ratio: number }> = {
  night: { source: DEFAULT_SCENE, ratio: 348 / 180 },
  line: { source: require('../assets/looks/line-cat.webp'), ratio: 390 / 270 },
  sweet: { source: require('../assets/looks/teacup.webp'), ratio: 210 / 166 },
  radio: { source: require('../assets/looks/radio-shelf.webp'), ratio: 350 / 172 },
};

// The same figure, sad, on a wrong answer (components/SadVerdict.tsx).
export const SAD_ART: typeof LOOK_ART = {
  night: { source: require('../assets/looks/sad-night.webp'), ratio: 96 / 88 },
  line: { source: require('../assets/looks/sad-line.webp'), ratio: 176 / 88 },
  sweet: { source: require('../assets/looks/sad-cup.webp'), ratio: 126 / 88 },
  radio: { source: require('../assets/looks/sad-radio.webp'), ratio: 140 / 88 },
};

// The night drawing of a look with a dark mode; a look that is not here keeps its one picture.
const NIGHT_ART: Partial<typeof LOOK_ART> = {
  radio: { source: require('../assets/looks/radio-shelf-night.webp'), ratio: 350 / 172 },
};
const NIGHT_SAD_ART: Partial<typeof LOOK_ART> = {
  radio: { source: require('../assets/looks/sad-radio-night.webp'), ratio: 140 / 88 },
};

export const lookArtFor = (look: NonNullable<Skin['look']>, mode: SkinMode) => (mode === 'dark' && NIGHT_ART[look]) || LOOK_ART[look];
export const sadArtFor = (look: NonNullable<Skin['look']>, mode: SkinMode) => (mode === 'dark' && NIGHT_SAD_ART[look]) || SAD_ART[look];
