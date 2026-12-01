// Hungarian word order is free to a degree: besides the taught (stored) order, a curated per-sentence list
// (data/sentences/order-hu.json: stored sentence_hu -> other correct orders) is accepted with a "less common" note.

// Same key for a stored sentence and a typed or stripped one: case, punctuation and spacing never matter (accents do).
export function normOrderKey(s: string): string {
  return s.toLowerCase().replace(/[.,!?;:"„”'()…–-]+/g, ' ').replace(/\s+/g, ' ').trim();
}

// Loaded on the first Hungarian sentence grade only, so the app start and the other languages never pay for it.
let table: Map<string, string[]> | null = null;

function loadTable(): Map<string, string[]> {
  if (!table) {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const raw = require('@/data/sentences/order-hu.json') as Record<string, string[]>;
    table = new Map(Object.entries(raw).map(([sentence, alts]) => [normOrderKey(sentence), alts]));
  }
  return table;
}

/** The other correct word orders of a stored Hungarian sentence ([] = none listed). */
export function huAltOrders(sentence: string): string[] {
  return loadTable().get(normOrderKey(sentence)) ?? [];
}

// Separable verb prefixes: "megeszem az almát" and "az almát eszem meg" are the same words.
const PREFIXES = ['meg', 'el', 'ki', 'be', 'fel', 'föl', 'le', 'át', 'vissza', 'haza', 'oda', 'ide', 'rá', 'össze', 'szét', 'hozzá', 'elő', 'bele', 'tovább', 'végig', 'keresztül', 'abba', 'félre', 'utána', 'neki', 'körül', 'fölé', 'alá', 'közbe', 'újjá', 'agyon', 'hátra', 'előre', 'helyre', 'rendbe', 'tönkre', 'létre', 'részt', 'végbe', 'teli', 'tele'];

const words = (s: string): string[] => normOrderKey(s).split(' ').filter(Boolean);

const multisetKey = (ws: string[]): string => [...ws].sort().join(' ');

/** Same words in another order; one separable verb prefix may be detached or attached (megeszem / eszem meg). */
export function sameWordsHu(a: string, b: string): boolean {
  const wa = words(a);
  const wb = words(b);
  if (multisetKey(wa) === multisetKey(wb)) return true;
  const joinedVariants = (ws: string[]): string[] => {
    const out: string[] = [];
    for (let i = 0; i < ws.length; i++) {
      if (!PREFIXES.includes(ws[i])) continue;
      for (let j = 0; j < ws.length; j++) {
        if (j === i) continue;
        const rest = ws.filter((_, k) => k !== i && k !== j);
        out.push(multisetKey([...rest, ws[i] + ws[j]]));
      }
    }
    return out;
  };
  return joinedVariants(wa).includes(multisetKey(wb)) || joinedVariants(wb).includes(multisetKey(wa));
}
