// After a mistake the learner does not get the same sentence again but a very similar one: the word that went wrong is in it in the
// same form, and something else has changed (Kálmán 2026-12-28): "Bebo leche." missed on "leche" -> "Compro leche.". The
// candidates are all sentences of the two modes plus data/sentences/similar.json. Only words the learner has, or that come next
// in the Words tab, may be in it.
// A word that is practised until it goes well comes back in the shortest sentence there is, beside easy words (Kálmán 2027-01-02).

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

/** Cuts up all sentences before the first mistake, one at a step (lib/inSlices.ts). */
export function* cutSteps(pairs: readonly SentencePair[], lang: AnswerSide, source: AnswerSide): Generator<void, void> {
  for (const [text, translations] of pairs) {
    wordsOf(text, lang);
    wordsOf(acceptedAnswers(translations)[0], source);
    yield;
  }
}

const main = (words: string[]) => words.filter((w) => !SMALL.has(w));
function notTyped(typed: string, best: string, side: AnswerSide): { all: string[]; missed: string[] } {
  const own = new Set(side !== 'en' ? sentenceTokens(typed, side) : canonicalEnglish(typed).split(' '));
  const all = [...new Set(wordsOf(best, side))];
  return { all, missed: all.filter((w) => !own.has(w)) };
}

/** How many words of one mistake are practised. */
const DRILL_MAX = 3;
/** The words to practise after an answer: the ones that went wrong now, then the ones still open from before (`open`) that this sentence
 *  did not have. None when only the order was wrong. */
export function wordsToDrill(typed: string, best: string, side: AnswerSide, right: boolean, open: readonly string[] = []): string[] {
  const { all, missed } = notTyped(right ? best : typed, best, side);
  const now = main(missed).length > 0 ? main(missed) : missed;
  return [...now, ...open.filter((w) => !all.includes(w))].slice(0, DRILL_MAX);
}

/** The words of the right answer that the typed one does not have. */
export function missedWords(typed: string, best: string, side: AnswerSide): string[] {
  const { all, missed } = notTyped(typed, best, side);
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
  /** The words to practise, one at a time and as easily as it gets; absent = what the answer lacks, in the most similar sentence. */
  words?: readonly string[];
  /** Sentences that were just on screen. */
  avoid?: readonly string[];
  pairs?: readonly SentencePair[];
  /** The language the sentence is translated from. */
  source?: AnswerSide;
}

/** In a practice sentence every word counts more than anything but a word that is not learned yet; one word alone is no sentence. */
const practiceScore = (length: number, first: number, covers: number): number => -10 * Math.max(length, 2) - (length < 2 ? 15 : 0) - 8 * (covers - 1) - first;

/** The most similar (with `words`: the easiest) other sentence with the missed word in it, or null. */
export function similarTo({ pair, typed, best, dir, vocab, words: wanted, avoid = [], pairs = ALL_PAIRS, source = 'en' }: SimilarDeps): SentencePair | null {
  const { lang } = vocab;
  const side = dir === 'en-es' ? lang : source;
  const practice = Boolean(wanted?.length);
  const missed = wanted?.length ? wanted : missedWords(typed, best, side);
  const own = wordsOf(pair[0], lang);
  const meanings = acceptedAnswers(pair[1]);
  const size = wordCount(pair[0]);
  // `most`: the score with every word of it known.
  const likely: { pair: SentencePair; words: string[]; most: number; at: number }[] = [];
  pairs.forEach((one, at) => {
    // first the question that most sentences fail, there are thousands of them
    const answer = wordsOf(side === lang ? one[0] : acceptedAnswers(one[1])[0], side);
    const covers = missed.filter((w) => answer.includes(w)).length;
    if (covers === 0 || one[0] === pair[0] || one[1] === pair[1] || one[0] === best || avoid.includes(one[0])) return;
    const longer = wordCount(one[0]) - Math.max(size, SHORT);
    if (longer > 1) return;
    const words = wordsOf(one[0], lang);
    const changed = Math.max(words.length, own.length) - shared(words, own);
    // the same words with other punctuation ("¡Felicidades, Ana!" for "Felicidades, Ana.") are no other sentence
    if (changed === 0) return;
    const most = practice
      ? practiceScore(words.length, missed.findIndex((w) => answer.includes(w)), covers)
      : covers * 10 - changed * 4 - (longer > 0 ? 15 : 0) - Math.abs(words.length - own.length);
    likely.push({ pair: one, words, most, at });
  });
  // Whether a word is known is the slow question (Hungarian endings): asked from the most similar down, and no more once none can be better.
  likely.sort((a, b) => b.most - a.most || a.at - b.at);
  let found: { pair: SentencePair; score: number; at: number } | null = null;
  for (const { pair: one, words, most, at } of likely) {
    if (found && most < found.score) break;
    if (found && most === found.score && at > found.at) continue;
    // the same meaning is no other sentence
    if (acceptedAnswers(one[1]).some((meaning) => meanings.includes(meaning))) continue;
    if (!words.every((w) => own.includes(w) || isKnownWord(w, lang, vocab.wider))) continue;
    const score: number = most - (practice ? 25 : 5) * words.filter((w) => !own.includes(w) && !isKnownWord(w, lang, vocab.known)).length;
    if (!found || score > found.score || (score === found.score && at < found.at)) found = { pair: one, score, at };
  }
  return found?.pair ?? null;
}
