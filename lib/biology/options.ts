// Step 1 of the ladder: the Spanish word and four Hungarian meanings, the right one plus three distractors.

import { splitMeanings } from './match';
import type { BioOption, BioWord } from './types';

const OPTION_COUNT = 4;

const norm = (text: string) => text.trim().toLocaleLowerCase('hu');

/** The text a word offers as one button: its first meaning. */
export function optionText(word: BioWord): string {
  return splitMeanings(word.hu)[0] ?? word.hu.trim();
}

function shuffle<T>(items: T[], rng: () => number): T[] {
  const out = [...items];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

/**
 * Four distinct buttons: the right meaning and three distractors from the deck. Same `pos` is preferred; a distractor
 * never shares a meaning (or the same button text) with the right word, nor with another distractor.
 * `rng` is injectable so tests are deterministic.
 */
export function buildOptions(word: BioWord, deck: BioWord[], rng: () => number = Math.random): BioOption[] {
  const taken = new Set(splitMeanings(word.hu).map(norm));
  const right = optionText(word);
  taken.add(norm(right));

  const others = deck.filter((w) => w.id !== word.id);
  const samePos = shuffle(others.filter((w) => w.pos === word.pos), rng);
  const otherPos = shuffle(others.filter((w) => w.pos !== word.pos), rng);

  const options: BioOption[] = [{ text: right, correct: true }];
  for (const cand of [...samePos, ...otherPos]) {
    if (options.length === OPTION_COUNT) break;
    const meanings = splitMeanings(cand.hu).map(norm);
    const text = optionText(cand);
    if (meanings.some((m) => taken.has(m)) || taken.has(norm(text))) continue;
    meanings.forEach((m) => taken.add(m));
    taken.add(norm(text));
    options.push({ text, correct: false });
  }
  return shuffle(options, rng);
}
