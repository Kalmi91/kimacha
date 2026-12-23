export type Level = 'A0' | 'A1' | 'A2' | 'B1' | 'B2' | 'C1' | 'C2';

export const LEVELS: Level[] = ['A0', 'A1', 'A2', 'B1', 'B2', 'C1', 'C2'];

// F-1 (K6 DECISION, 2026-08-26): word-class metadata for the game
// modules (bubble-pop, odd-one-out, ...). Both fields are optional so
// unannotated entries (e.g. the words-open conj/det/interj cards) keep type-checking.
export type WordPos = 'noun' | 'verb' | 'adj' | 'adv' | 'pron' | 'prep' | 'num' | 'phrase';
export type WordGender = 'm' | 'f' | 'mf' | 'n' | '-';

// a word that lives only in Mexico (ahorita, chido...) is
// marked on the card with a flag emoji showing which country uses it. No field =
// from Spain, no flag (the default).
export type WordRegion = 'mx' | 'es';

// a word gets a separate card only if its
// plural is irregular (el lápiz -> los lápices) or the word exists only in the plural (las gafas).
// In that case a pictogram label on the card shows why it is asked separately.
export type WordPlural = 'irregular' | 'only';

// Issue #3, section 4: the fields are REQUIRED, but every word file comes in with an
// `as WordEntry[]` cast, so the compiler does not see when an entry lacks
// one of them. An incomplete band entry would then show up only at runtime, as an empty
// card. The cast cannot be removed (the structure of the JSON modules is wider than
// the hand-written type), so the promise is kept by a TEST: the
// `lib/__tests__/corpusIntegrity.test.ts` case "every corpus entry carries…" checks
// it for every corpus. A new language band takes on the same: today's
// Spanish and English sets both carry both surface languages.
export interface WordEntry {
  id: number;
  level: Level;
  es: string;
  en: string;
  sentence_es: string;
  sentence_en: string;
  pos?: WordPos;
  gender?: WordGender;
  region?: WordRegion;
  plural?: WordPlural;
  // e.g. the preterite lessons (indefinido-regular, indefinido-irregular): the lesson filters the word out of the
  // focus mode/lessonWordIds(), the card itself stays, no progress is lost.
  vosotros?: boolean;
  [key: string]: string | number | boolean | undefined;
}

import { findDeWord, getDeWords } from './deWords';
import { getHuWords } from './huWords';
import { findOpenWordByForm, getOpenWords } from './openWords';

import { normalizeWordToken } from './wordToken';

export { normalizeWordToken };

const LEADING_ARTICLE = /^(el|la|los|las|un|una|unos|unas|the|a|an|to|der|die|das|ein|eine|az|egy)\s+/;

// the lookup by text (glossary, mixed read-aloud)
// runs on the words-open cards (data/openWords.ts), not on the old word list. The Hungarian course
// (learned language 'hu') has no words-open card to tap: it runs on the Hungarian deck (data/huWords.ts).
// The German course (learned language 'de') runs on the German deck (data/deWords.ts), never on a Spanish card.
function allWordsFor(lang: string): WordEntry[] {
  if (lang === 'de') return getDeWords();
  return lang === 'hu' ? getHuWords() : getOpenWords();
}

// A headword field can carry several glosses ("the lorry / the truck"), and each
// of them is a legitimate tap target, with and without its article.
function textKeysOf(value: string): string[] {
  const keys: string[] = [];
  for (const part of value.split(' / ')) {
    const norm = normalizeWordToken(part);
    if (!norm) continue;
    keys.push(norm);
    const bare = norm.replace(LEADING_ARTICLE, '');
    if (bare && bare !== norm) keys.push(bare);
    // the card head of an inflected form is "hagan (hacer)", the sentence has "hagan",
    // so the form before the parenthesis is a key on its own too.
    if (part.includes('(')) {
      const head = normalizeWordToken(part.replace(/\([^)]*\)/g, ' '));
      if (head && head !== norm) keys.push(head);
    }
  }
  return keys;
}

const textIndex: Record<string, Map<string, WordEntry>> = {};

function textIndexFor(lang: string, field: string): Map<string, WordEntry> {
  const cacheKey = `${lang}|${field}`;
  if (!textIndex[cacheKey]) {
    const map = new Map<string, WordEntry>();
    for (const w of allWordsFor(lang)) {
      const value = w[field];
      if (typeof value !== 'string') continue;
      // First card wins, so the lowest level owns a word shared by several cards.
      for (const key of textKeysOf(value)) if (!map.has(key)) map.set(key, w);
    }
    textIndex[cacheKey] = map;
  }
  return textIndex[cacheKey];
}

// Multi-word keys bucketed by their last word: a full scan per token made a long word list take seconds on the phone.
const tailIndex: Record<string, Map<string, [string, WordEntry][]>> = {};

function tailIndexFor(lang: string, field: string): Map<string, [string, WordEntry][]> {
  const cacheKey = `${lang}|${field}`;
  if (!tailIndex[cacheKey]) {
    const map = new Map<string, [string, WordEntry][]>();
    for (const [key, entry] of textIndexFor(lang, field)) {
      const cut = key.lastIndexOf(' ');
      if (cut < 0) continue;
      const tail = key.slice(cut + 1);
      const bucket = map.get(tail);
      if (bucket) bucket.push([key, entry]);
      else map.set(tail, [[key, entry]]);
    }
    tailIndex[cacheKey] = map;
  }
  return tailIndex[cacheKey];
}

// The multi-word headwords of the Hungarian deck are mostly phrases ("a fű a kertben"), and the tail of a phrase is
// not its meaning: of them only "pronoun + verb" (én vagyok) is the card of its verb form.
const HU_PRONOUN_HEAD = /^(én|te|ő|mi|ti|ők|ön|önök) $/;

// German phrases ("guten Morgen", "wie geht es dir") are no meaning of their last word either.
function tailBelongsToCard(key: string, tail: string, lang: string): boolean {
  if (lang === 'de') return false;
  return lang !== 'hu' || HU_PRONOUN_HEAD.test(key.slice(0, key.length - tail.length));
}

// `field` is the language the tapped text is written in ('es', 'en'),
// `lang` the branch being learned: 'hu' looks the token up in the Hungarian deck, 'de' in the German deck, every other branch in words-open.
export function findWordByText(token: string, field: string, lang: string = 'es'): WordEntry | undefined {
  const norm = normalizeWordToken(token);
  if (!norm) return undefined;
  // German text in a German lesson: the headword or an inflected form of it (data/deWords.ts).
  if (lang === 'de' && field === 'de') return findDeWord(token);
  const map = textIndexFor(lang, field);
  const direct = map.get(norm) ?? map.get(norm.replace(LEADING_ARTICLE, ''));
  if (direct) return direct;
  // A sentence writes "hablas", the card is headed "tú hablas": a token that is
  // the last word of a multi-word headword still belongs to that card.
  for (const [key, entry] of tailIndexFor(lang, field).get(norm.slice(norm.lastIndexOf(' ') + 1)) ?? []) {
    // a set phrase card ("en voz alta") is no meaning of its last word either: glossPhrases shows it where it stands
    if (key.endsWith(` ${norm}`) && entry.openPos !== 'phrase' && tailBelongsToCard(key, norm, lang)) return entry;
  }
  // An inflected/plural/gendered form belongs to the base-form words-open card (Spanish only, never in the German course).
  if (field === 'es' && lang !== 'de') return findOpenWordByForm(norm);
  return undefined;
}
