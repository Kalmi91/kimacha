// The rules of a set phrase card (pos "phrase"), used by scripts/words-open-check.mjs: the lemma (= es) is the whole
// phrase, two to four words in lowercase, without a slash; in the card's sentence those words stand next to each
// other, unchanged, and each of them is tagged with the phrase's lemma.

export const isPhraseLemma = (lemma) => {
  const words = lemma.split(' ');
  return words.length >= 2 && words.length <= 4 && words.every((w) => /^[a-záéíóúñü]+$/.test(w));
};

/** True when `tokens[i]` is one of the words of the phrase `lemma`, standing whole and tagged with it around place i. */
export function inPhrase(tokens, lemmas, lemma, i) {
  const words = lemma.split(' ');
  return words.some((_, at) => words.every((w, k) => tokens[i - at + k] === w && lemmas[i - at + k] === lemma));
}
