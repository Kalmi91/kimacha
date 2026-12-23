// The Rooftop-night word pictures: one small drawing per word, shown in every skin on the A1 new-word card,
// the next-day recall card and the revealed answer (components/learn/AnswerWordArt.tsx). The map is generated
// (data/wordArtMap1.ts, data/wordArtMap2.ts); data/__tests__/wordArt.test.ts checks that the files, the sizes and the card ids agree.
// The pictures are shared by every learned language: the ids are the card ids of the same meaning in the A1 and A2 lists
// (h = Hungarian, o = Spanish, e = English, d = German). Same meaning, not the same spelling; no word list is changed.
import type { ImageSourcePropType } from 'react-native';
import { WORD_ART_1 } from './wordArtMap1';
import { WORD_ART_2 } from './wordArtMap2';

// The card of a word without its own picture shows this scene.
export const DEFAULT_SCENE: ImageSourcePropType = require('../assets/word-art/rooftop/default-scene.webp');

// `source` is a getter: a picture is required only when it is asked for, not at startup.
export type WordArt = { source: ImageSourcePropType; ids: string[] };

export const WORD_ART: Record<string, WordArt> = { ...WORD_ART_1, ...WORD_ART_2 };

let byId: Map<string, WordArt> | null = null;

function artOf(id: string): WordArt | undefined {
  if (!byId) {
    byId = new Map();
    for (const art of Object.values(WORD_ART)) for (const i of art.ids) byId.set(i, art);
  }
  return byId.get(id);
}

/** The picture of a card id, or undefined when the word has none. The index is built on first use and reads no picture; the files load one at a time. */
export function wordArtFor(id: string): ImageSourcePropType | undefined {
  return artOf(id)?.source;
}

/** Whether the word has its own picture; loads none. */
export function hasWordArt(id: string | undefined): boolean {
  return !!id && !!artOf(id);
}
