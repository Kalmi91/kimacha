// The translation under the sentence of a "why" question (FB913). It stays away until the answer when it names the right
// option: a word (or a form of it) of the translation that stands in the right option and in none of the others.

const words = (s: string): string[] =>
  s
    .toLowerCase()
    .split(/[^\p{L}\p{N}]+/u)
    .filter((w) => w.length >= 4);

const sameWord = (a: string, b: string): boolean => a === b || (a.length >= 5 && b.length >= 5 && a.slice(0, 5) === b.slice(0, 5));

export function trGivesAway(tr: string, options: string[], correctIndex: number): boolean {
  const own = words(options[correctIndex] ?? '').filter((w) => !options.some((o, i) => i !== correctIndex && words(o).some((x) => sameWord(x, w))));
  return words(tr).some((w) => own.some((o) => sameWord(o, w)));
}
