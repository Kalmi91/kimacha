// The little picture of each look: the night scene (E), the one-line cat (H), the teacup (D), the radio shelf (A), the race car (B), the garland (C).
// Only the picture of the look on screen is mounted (the picker mounts all six while its step is open).
import type { ImageSourcePropType } from 'react-native';

import type { Skin, SkinMode } from '@/constants/Skins';
import { DEFAULT_SCENE } from '@/data/wordArt';

// ratio = width / height of the drawing.
export const LOOK_ART: Record<NonNullable<Skin['look']>, { source: ImageSourcePropType; ratio: number }> = {
  night: { source: DEFAULT_SCENE, ratio: 348 / 180 },
  line: { source: require('../assets/looks/line-cat.webp'), ratio: 390 / 270 },
  sweet: { source: require('../assets/looks/teacup.webp'), ratio: 210 / 166 },
  radio: { source: require('../assets/looks/radio-shelf.webp'), ratio: 350 / 172 },
  race: { source: require('../assets/looks/race-car.webp'), ratio: 350 / 164 },
  folk: { source: require('../assets/looks/folk-garland.webp'), ratio: 410 / 128 },
};

// Folk night's word pictures hold the subject only: the flowers beside it and the dotted ground are this one picture, behind all of them.
export const FOLK_FRAME: ImageSourcePropType = require('../assets/word-art/folk-frame.webp');

// The figure on a wrong answer (components/SadVerdict.tsx): the look's own one, sad; Night's cat flies on by rocket instead
// (Kálmán 2027-01-01: a crying cat only takes up room).
export const SAD_ART: typeof LOOK_ART = {
  night: { source: require('../assets/looks/wrong-night.webp'), ratio: 366 / 264 },
  line: { source: require('../assets/looks/sad-line.webp'), ratio: 176 / 88 },
  sweet: { source: require('../assets/looks/sad-cup.webp'), ratio: 126 / 88 },
  radio: { source: require('../assets/looks/sad-radio.webp'), ratio: 140 / 88 },
  race: { source: require('../assets/looks/sad-race.webp'), ratio: 422 / 264 },
  folk: { source: require('../assets/looks/sad-folk.webp'), ratio: 120 / 88 },
};

// The night drawing of a look with a dark mode; a look that is not here keeps its one picture.
const NIGHT_ART: Partial<typeof LOOK_ART> = {
  sweet: { source: require('../assets/looks/teacup-night.webp'), ratio: LOOK_ART.sweet.ratio },
  radio: { source: require('../assets/looks/radio-shelf-night.webp'), ratio: LOOK_ART.radio.ratio },
  race: { source: require('../assets/looks/race-car-night.webp'), ratio: LOOK_ART.race.ratio },
};
const NIGHT_SAD_ART: Partial<typeof LOOK_ART> = {
  sweet: { source: require('../assets/looks/sad-cup-night.webp'), ratio: SAD_ART.sweet.ratio },
  radio: { source: require('../assets/looks/sad-radio-night.webp'), ratio: SAD_ART.radio.ratio },
  race: { source: require('../assets/looks/sad-race-night.webp'), ratio: SAD_ART.race.ratio },
};

type Look = NonNullable<Skin['look']>;
export const lookArtFor = (look: Look, mode: SkinMode) => (mode === 'dark' && NIGHT_ART[look]) || LOOK_ART[look];
export const sadArtFor = (look: Look, mode: SkinMode) => (mode === 'dark' && NIGHT_SAD_ART[look]) || SAD_ART[look];

// María's portrait on her chat card (Speak tab): every look has its own drawing.
const MARIA_ART: Record<Look, ImageSourcePropType> = {
  night: require('../assets/looks/maria-night.webp'),
  line: require('../assets/looks/maria-line.webp'),
  sweet: require('../assets/looks/maria-sweet.webp'),
  radio: require('../assets/looks/maria-radio.webp'),
  race: require('../assets/looks/maria-race.webp'),
  folk: require('../assets/looks/maria-folk.webp'),
};
const NIGHT_MARIA_ART: Partial<typeof MARIA_ART> = {
  sweet: require('../assets/looks/maria-sweet-night.webp'),
  radio: require('../assets/looks/maria-radio-night.webp'),
  race: require('../assets/looks/maria-race-night.webp'),
};
export const mariaArtFor = (look: Look, mode: SkinMode) => (mode === 'dark' && NIGHT_MARIA_ART[look]) || MARIA_ART[look];
