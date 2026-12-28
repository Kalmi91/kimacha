// After a mistake the learner does not get the same sentence again but a very similar one: the word that went wrong is in it in the
// same form, and something else has changed (Kálmán 2026-12-28): "Bebo leche." missed on "leche" -> "Compro leche.". The
// candidates are all sentences of the two modes plus data/sentences/similar.json. Only words the learner has, or that come next
// in the Words tab, may be in it.

import { sentenceTokens } from '@/lib/knownSentence';
import { acceptedAnswers, canonicalEnglish } from '@/lib/sentenceAnswers';
import { wordCount, type Direction, type SentencePair, type Vocabulary } from '@/lib/sentenceGrow';
import { ALL_PAIRS } from '@/lib/sentenceTalk';

// Missing one of these is not "the word that went wrong" when another word did too.
const SMALL = new Set(
  ('el la los las un una unos unas de del a al en con y o no mi tu su me te se lo le yo tú él ella es ' +
    'the an i you he she it we they is are am do does not to of in on at my your his her and').split(' '),
);
/** A sentence of 2 words may be answered with one of 3; else a similar one is not longer (unless nothing else has the word). */
const SHORT = 3;

const wordsOf = (text: string, side: 'es' | 'en'): string[] => (side === 'es' ? sentenceTokens(text, 'es') : canonicalEnglish(text).split(' ').filter(Boolean));

/** The words of the right answer that the typed one does not have. */
export function missedWords(typed: string, best: string, side: 'es' | 'en'): string[] {
  const own = new Set(wordsOf(typed, side));
  const all = [...new Set(wordsOf(best, side))];
  const missed = all.filter((w) => !own.has(w));
  const main = (words: string[]) => words.filter((w) => !SMALL.has(w));
  // only the order was wrong: any word of the sentence will do
  return [main(missed), missed, main(all), all].find((list) => list.length > 0) ?? [];
}

function shared(a: readonly string[], b: readonly string[]): number {
  const left = [...b];
  let n = 0;
  for (const word of a) {
    const at = left.indexOf(word);
    if (at < 0) continue;
    left.splice(at, 1);
    n++;
  }
  return n;
}

export interface SimilarDeps {
  /** The sentence that went wrong, the answer, and the right one that was shown for it. */
  pair: SentencePair;
  typed: string;
  best: string;
  dir: Direction;
  vocab: Vocabulary;
  /** Sentences that were just on screen. */
  avoid?: readonly string[];
  pairs?: readonly SentencePair[];
}

/** The most similar other sentence with the missed word in it, or null. */
export function similarTo({ pair, typed, best, dir, vocab, avoid = [], pairs = ALL_PAIRS }: SimilarDeps): SentencePair | null {
  const side = dir === 'en-es' ? 'es' : 'en';
  const missed = missedWords(typed, best, side);
  const spanish = wordsOf(pair[0], 'es');
  const english = acceptedAnswers(pair[1]);
  const size = wordCount(pair[0]);
  let found: { pair: SentencePair; score: number } | null = null;
  for (const one of pairs) {
    if (one[0] === pair[0] || one[0] === best || avoid.includes(one[0]) || acceptedAnswers(one[1]).some((en) => english.includes(en))) continue;
    const longer = wordCount(one[0]) - Math.max(size, SHORT);
    if (longer > 1) continue;
    const answer = new Set(wordsOf(side === 'es' ? one[0] : acceptedAnswers(one[1])[0], side));
    const covers = missed.filter((w) => answer.has(w)).length;
    if (covers === 0) continue;
    const words = wordsOf(one[0], 'es');
    if (!words.every((w) => vocab.wider.has(w) || spanish.includes(w))) continue;
    const fresh = words.filter((w) => !vocab.known.has(w) && !spanish.includes(w)).length;
    const changed = Math.max(words.length, spanish.length) - shared(words, spanish);
    const score = covers * 10 - changed * 4 - fresh * 5 - (longer > 0 ? 15 : 0) - Math.abs(words.length - spanish.length);
    if (!found || score > found.score) found = { pair: one, score };
  }
  return found?.pair ?? null;
}
