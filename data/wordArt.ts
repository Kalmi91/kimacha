// The Rooftop-night word pictures: one small drawing per word, shown only on the new-word card of the night skin
// (components/learn/NightWordArt.tsx). Metro can only do static require, so the file -> source map is by hand here;
// data/__tests__/wordArt.test.ts checks that the files, the sizes and the card ids agree.
// The pictures are shared by every learned language: the ids are the card ids of the same meaning in the A1 lists
// (h = Hungarian, o = Spanish, e = English, d = German). Same meaning, not the same spelling; no word list is changed.
import type { ImageSourcePropType } from 'react-native';

// The card of a word without its own picture shows this scene.
export const DEFAULT_SCENE: ImageSourcePropType = require('../assets/word-art/rooftop/default-scene.webp');

type WordArt = { source: ImageSourcePropType; ids: string[] };

export const WORD_ART: Record<string, WordArt> = {
  cat: { source: require('../assets/word-art/rooftop/cat.webp'), ids: ['h6561', 'o113', 'e5124', 'd100113'] },
  coffee: { source: require('../assets/word-art/rooftop/coffee.webp'), ids: ['h6166', 'o28', 'e5060', 'd100028', 'h6252'] },
  mother: { source: require('../assets/word-art/rooftop/mother.webp'), ids: ['h6210', 'o38', 'e7759', 'd100038'] },
  father: { source: require('../assets/word-art/rooftop/father.webp'), ids: ['h6211', 'o39', 'e7760', 'd100039'] },
  dog: { source: require('../assets/word-art/rooftop/dog.webp'), ids: ['h6560', 'o112', 'e5018', 'd100112'] },
  mug: { source: require('../assets/word-art/rooftop/mug.webp'), ids: ['h9884'] },
  water: { source: require('../assets/word-art/rooftop/water.webp'), ids: ['h6160', 'o24', 'e5860', 'd100024', 'h6251'] },
  house: { source: require('../assets/word-art/rooftop/house.webp'), ids: ['h6260', 'e5220', 'd306260', 'o19', 'd100019'] },
  night: { source: require('../assets/word-art/rooftop/night.webp'), ids: ['h9887', 'o55', 'e5887', 'd100055'] },
  friend: { source: require('../assets/word-art/rooftop/friend.webp'), ids: ['h6138', 'o40', 'e5839', 'd100040', 'h9404', 'o4382'] },
  family: { source: require('../assets/word-art/rooftop/family.webp'), ids: ['h6139', 'o41', 'e5046', 'd100041'] },
  child: { source: require('../assets/word-art/rooftop/child.webp'), ids: ['h6217', 'e7761', 'd306217', 'o45', 'd100045'] },
  bread: { source: require('../assets/word-art/rooftop/bread.webp'), ids: ['h6161', 'o27', 'e5053', 'd100027', 'h6250'] },
  money: { source: require('../assets/word-art/rooftop/money.webp'), ids: ['h6164', 'o123', 'e5866', 'd100123'] },
  beer: { source: require('../assets/word-art/rooftop/beer.webp'), ids: ['h6167', 'e8327', 'd306167', 'h6253'] },
  ticket: { source: require('../assets/word-art/rooftop/ticket.webp'), ids: ['h6168', 'd306168', 'h6501'] },
  doctor: { source: require('../assets/word-art/rooftop/doctor.webp'), ids: ['h6169', 'o244', 'e5864', 'd100244', 'd306169'] },
  street: { source: require('../assets/word-art/rooftop/street.webp'), ids: ['h6178', 'o120', 'e5878', 'd100120'] },
  bus: { source: require('../assets/word-art/rooftop/bus.webp'), ids: ['h6198', 'o671', 'd100671'] },
  train: { source: require('../assets/word-art/rooftop/train.webp'), ids: ['h6199', 'o628', 'e8226', 'd100628'] },
  food: { source: require('../assets/word-art/rooftop/food.webp'), ids: ['h6162', 'o26', 'e5861', 'd100026'] },
  day: { source: require('../assets/word-art/rooftop/day.webp'), ids: ['h9885', 'o53', 'e5165', 'd100053'] },
  evening: { source: require('../assets/word-art/rooftop/evening.webp'), ids: ['h9886', 'e5886'] },
  shop: { source: require('../assets/word-art/rooftop/shop.webp'), ids: ['h6191', 'o119', 'e5894', 'd100119', 'd306191', 'h6480'] },
};

let byId: Map<string, ImageSourcePropType> | null = null;

/** The picture of a card id, or undefined when the word has none. Built on first use; the files themselves load one at a time. */
export function wordArtFor(id: string): ImageSourcePropType | undefined {
  if (!byId) {
    byId = new Map();
    for (const art of Object.values(WORD_ART)) for (const i of art.ids) byId.set(i, art.source);
  }
  return byId.get(id);
}
