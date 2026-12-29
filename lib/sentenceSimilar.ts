// After a mistake the learner does not get the same sentence again but a very similar one: the word that went wrong is in it in the
// same form, and something else has changed (Kálmán 2026-12-28): "Bebo leche." missed on "leche" -> "Compro leche.". The
// candidates are all sentences of the two modes plus data/sentences/similar.json. Only words the learner has, or that come next
// in the Words tab, may be in it.

import { isKnownWord, sentenceTokens } from '@/lib/knownSentence';
import { acceptedAnswers, type AnswerSide } from '@/lib/sentenceAnswers';
import { canonicalEnglish } from '@/lib/sentenceEnglish';
import { wordCount, type Direction, type SentencePair, type Vocabulary } from '@/lib/sentenceGrow';
import { ALL_PAIRS } from '@/lib/sentenceTalk';

// Missing one of these is not "the word that went wrong" when another word did too.
const SMALL = new Set(
  ('el la los las un una unos unas de del a al en con y o no mi tu su me te se lo le yo tú él ella es ' +
    'the an i you he she it we they is are am do does not to of in on at my your his her and ' +
    'az egy és nem is van én ő ez ' +
    'der die das den dem ein eine einen ich du er sie es wir ihr und ist sind bin bist nicht mein dein sein mir dir zu').split(' '),
);
/** A sentence of 2 words may be answered with one of 3; else a similar one is not longer (unless nothing else has the word). */
const SHORT = 3;

// Every sentence is looked through after each mistake: its words are cut up once.
const cut: Record<AnswerSide, Map<string, string[]>> = { en: new Map(), es: new Map(), hu: new Map(), de: new Map() };
function wordsOf(text: string, side: AnswerSide): string[] {
  let words = cut[side].get(text);
  if (!words) {
    words = side !== 'en' ? sentenceTokens(text, side) : canonicalEnglish(text).split(' ').filter(Boolean);
    cut[side].set(text, words);
  }
  return words;
}

/** The words of the right answer that the typed one does not have. */
export function missedWords(typed: string, best: string, side: AnswerSide): string[] {
  const own = new Set(side !== 'en' ? sentenceTokens(typed, side) : canonicalEnglish(typed).split(' '));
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
  /** The language the sentence is translated from. */
  source?: AnswerSide;
}

/** The most similar other sentence with the missed word in it, or null. */
export function similarTo({ pair, typed, best, dir, vocab, avoid = [], pairs = ALL_PAIRS, source = 'en' }: SimilarDeps): SentencePair | null {
  const { lang } = vocab;
  const side = dir === 'en-es' ? lang : source;
  const missed = missedWords(typed, best, side);
  const own = wordsOf(pair[0], lang);
  const meanings = acceptedAnswers(pair[1]);
  const size = wordCount(pair[0]);
  let found: { pair: SentencePair; score: number } | null = null;
  for (const one of pairs) {
    if (one[0] === pair[0] || one[0] === best || avoid.includes(one[0])) continue;
    const longer = wordCount(one[0]) - Math.max(size, SHORT);
    if (longer > 1) continue;
    const answer = new Set(wordsOf(side === lang ? one[0] : acceptedAnswers(one[1])[0], side));
    const covers = missed.filter((w) => answer.has(w)).length;
    if (covers === 0) continue;
    // the same meaning is no other sentence (asked here, not first: it is the slow question, and most sentences are out by now)
    if (acceptedAnswers(one[1]).some((meaning) => meanings.includes(meaning))) continue;
    const words = wordsOf(one[0], lang);
    if (!words.every((w) => own.includes(w) || isKnownWord(w, lang, vocab.wider))) continue;
    const fresh = words.filter((w) => !own.includes(w) && !isKnownWord(w, lang, vocab.known)).length;
    const changed = Math.max(words.length, own.length) - shared(words, own);
    // the same words with other punctuation ("¡Felicidades, Ana!" for "Felicidades, Ana.") are no other sentence
    if (changed === 0) continue;
    const score = covers * 10 - changed * 4 - fresh * 5 - (longer > 0 ? 15 : 0) - Math.abs(words.length - own.length);
    if (!found || score > found.score) found = { pair: one, score };
  }
  return found?.pair ?? null;
}
