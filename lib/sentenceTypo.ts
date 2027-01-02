// The Sentences tab is about building sentences, not about spelling (Kálmán 2026-12-30): a slip of the finger in a longer word does not
// make the sentence wrong. Never forgiven: another real word ("cuarto" / "cuatro"), a different ending ("hablo" / "habla": that is
// grammar), a short word, and a missing accent where accents count. Pure.

import { sentenceTokens } from '@/lib/knownSentence';
import { acceptedAnswers, type AnswerSide } from '@/lib/sentenceAnswers';
import type { SentencePair } from '@/lib/sentenceGrow';

const MIN_LETTERS = 5;
/** From this length on two letters may be off. */
const LONG = 9;
/** The end of a word is its grammar; Hungarian has the longest endings. */
const ENDING: Record<AnswerSide, number> = { es: 2, en: 2, de: 2, hu: 3 };

/** Letters to change, add, drop or swap with their neighbour. */
export function distance(a: string, b: string): number {
  const d = Array.from({ length: a.length + 1 }, (_, i) => Array.from({ length: b.length + 1 }, (_, j) => (i === 0 ? j : j === 0 ? i : 0)));
  for (let i = 1; i <= a.length; i++) {
    for (let j = 1; j <= b.length; j++) {
      d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + 1);
    }
  }
  return d[a.length][b.length];
}

const bare = (word: string): string => word.normalize('NFD').replace(/\p{M}/gu, '');

/** Whether `typed` is `right` with a slip in it. */
export function isSlip(typed: string, right: string, side: AnswerSide): boolean {
  if (typed === right || right.length < MIN_LETTERS || bare(typed) === bare(right)) return false;
  // two letters that changed places ("hermnao") never make another ending
  const swapped = typed.length === right.length && [...typed].sort().join('') === [...right].sort().join('');
  if (!swapped && typed.slice(-ENDING[side]) !== right.slice(-ENDING[side])) return false;
  return distance(typed, right) <= (right.length >= LONG ? 2 : 1);
}

/** Whether a sentence of the set uses the word on this side: such a word is never a slip. */
function isRealWord(word: string, pairs: readonly SentencePair[], side: AnswerSide, own: boolean): boolean {
  // only the few sentences with these letters in them are cut into words: cutting up all of them takes a phone half a second
  const [letters] = word.split("'");
  return pairs.some((pair) => pair[own ? 1 : 0].toLowerCase().includes(letters) && (own ? acceptedAnswers(pair[1]) : [pair[0]]).some((text) => sentenceTokens(text, side).includes(word)));
}

/** The answer with its slips put right, and the words that had one; null when it has none. `own`: it is written in the learner's own language. */
export function withoutSlips(typed: string, accepted: string, side: AnswerSide, pairs: readonly SentencePair[], own: boolean): { text: string; words: string[] } | null {
  const right = new Set(acceptedAnswers(accepted).flatMap((text) => sentenceTokens(text, side)));
  const words: string[] = [];
  const text = typed.replace(/[\p{L}\p{M}']+/gu, (token) => {
    const low = token.toLowerCase();
    if (right.has(low)) return token;
    const meant = [...right].find((one) => isSlip(low, one, side));
    if (!meant || isRealWord(low, pairs, side, own)) return token;
    words.push(meant);
    return meant;
  });
  return words.length > 0 ? { text, words } : null;
}
