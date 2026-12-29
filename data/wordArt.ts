// The Rooftop-night word pictures: one small drawing per word, shown in the Night look on the new-word card
// (components/learn/*WordCard.tsx) and on the revealed answer (components/learn/AnswerWordArt.tsx). The map is generated
// (data/wordArtMap*.ts); data/__tests__/wordArt.test.ts checks that the files, the sizes and the card ids agree.
// Each map file has its own numbered picture folder: Metro lists a picture's whole folder again for every picture, so one folder
// of thousands makes every build slow (6742 pictures: over 20 minutes). Keep a folder under about 600 pictures.
// The other looks' sets (wordArtLooks.ts) lie as files in the APK on Android: run node scripts/word-art-keys.mjs after a change there.
// The pictures are shared by every learned language: the ids are the card ids of the same meaning in the word lists, A0 to C1
// (h = Hungarian, o = Spanish, e = English, d = German). Same meaning, not the same spelling; no word list is changed.
// A word of the letter-sound lessons (data/grammar/sounds-*.json) that is no card has a picture of its own: key and id s-...
// Every card has a picture, a card with a photo too (its photo is not on the answer); the test fails when a new card comes without one.
import type { ImageSourcePropType } from 'react-native';
import { WORD_ART_1 } from './wordArtMap1';
import { WORD_ART_2 } from './wordArtMap2';
import { WORD_ART_3 } from './wordArtMap3';
import { WORD_ART_4 } from './wordArtMap4';
import { WORD_ART_5 } from './wordArtMap5';
import { WORD_ART_6 } from './wordArtMap6';
import { WORD_ART_7 } from './wordArtMap7';
import { WORD_ART_8 } from './wordArtMap8';
import { WORD_ART_9 } from './wordArtMap9';
import { WORD_ART_10 } from './wordArtMap10';
import { WORD_ART_11 } from './wordArtMap11';
import { WORD_ART_12 } from './wordArtMap12';
import { WORD_ART_LOOKS } from './wordArtLooks';

// The card of a word without its own picture shows this scene.
export const DEFAULT_SCENE: ImageSourcePropType = require('../assets/word-art/rooftop/default-scene.webp');

// `source` is a getter: a picture is required only when it is asked for, not at startup.
export type WordArt = { source: ImageSourcePropType; ids: string[] };

export const WORD_ART: Record<string, WordArt> = { ...WORD_ART_1, ...WORD_ART_2, ...WORD_ART_3, ...WORD_ART_4, ...WORD_ART_5, ...WORD_ART_6, ...WORD_ART_7, ...WORD_ART_8, ...WORD_ART_9, ...WORD_ART_10, ...WORD_ART_11, ...WORD_ART_12 };

let byId: Map<string, string> | null = null;

/** The picture's key of a card id. The index is built on first use and reads no picture; the files load one at a time. */
function keyFor(id: string): string | undefined {
  if (!byId) {
    byId = new Map();
    for (const [key, art] of Object.entries(WORD_ART)) for (const i of art.ids) byId.set(i, key);
  }
  return byId.get(id);
}

/** The Night look's picture of a card id, or undefined when the word has none. */
export function wordArtFor(id: string): ImageSourcePropType | undefined {
  const key = keyFor(id);
  return key === undefined ? undefined : WORD_ART[key].source;
}

export type LightLook = keyof typeof WORD_ART_LOOKS;

/** The picture drawn in a light look's own style, or undefined: a look never shows another look's picture. */
export function ownWordArtFor(id: string, look: LightLook): ImageSourcePropType | undefined {
  const key = keyFor(id);
  return key === undefined ? undefined : WORD_ART_LOOKS[look][key]?.source;
}
