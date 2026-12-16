// The Hungarian / German meaning of a words-open card (data/words-open/gloss-<lang>/<level>.json, key `k` = the card's
// `order`), for the tap-to-translate bubble of a Hungarian or German learner. Required on the first call, not at import time.
type GlossLang = 'hu' | 'de';

const maps: Partial<Record<GlossLang, Map<number, string>>> = {};

function mapFor(lang: GlossLang): Map<number, string> {
  let map = maps[lang];
  if (!map) {
    map = new Map();
    const files: { k: number; hu?: string; de?: string }[][] =
      lang === 'hu'
        ? [
            require('@/data/words-open/gloss-hu/a1.json'),
            require('@/data/words-open/gloss-hu/a2.json'),
            require('@/data/words-open/gloss-hu/b1.json'),
            require('@/data/words-open/gloss-hu/b2.json'),
            require('@/data/words-open/gloss-hu/c1.json'),
          ]
        : [
            require('@/data/words-open/gloss-de/a1.json'),
            require('@/data/words-open/gloss-de/a2.json'),
            require('@/data/words-open/gloss-de/b1.json'),
            require('@/data/words-open/gloss-de/b2.json'),
            require('@/data/words-open/gloss-de/c1.json'),
          ];
    for (const file of files) for (const g of file) if (g[lang]) map.set(g.k, g[lang] as string);
    maps[lang] = map;
  }
  return map;
}

/** The meaning of the words-open card `order` in `lang`, or undefined when the overlay has none. */
export function openCardGloss(order: number, lang: string): string | undefined {
  return lang === 'hu' || lang === 'de' ? mapFor(lang).get(order) : undefined;
}

let huDeckDe: Map<number, string> | null = null;

/** The German meaning of a card of the Hungarian deck (data/words/hu/gloss-de, key `k` = the card's id); the deck itself carries en and es. */
export function huCardGloss(id: number, lang: string): string | undefined {
  if (lang !== 'de') return undefined;
  if (!huDeckDe) {
    huDeckDe = new Map();
    const files: { k: number; de?: string }[][] = [
      require('@/data/words/hu/gloss-de/a0.json'),
      require('@/data/words/hu/gloss-de/a1.json'),
      require('@/data/words/hu/gloss-de/a2.json'),
      require('@/data/words/hu/gloss-de/b1.json'),
      require('@/data/words/hu/gloss-de/b2.json'),
      require('@/data/words/hu/gloss-de/c1.json'),
    ];
    for (const file of files) for (const g of file) if (g.de) huDeckDe.set(g.k, g.de);
  }
  return huDeckDe.get(id);
}
