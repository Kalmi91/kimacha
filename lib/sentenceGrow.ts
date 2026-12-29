// The growing sentence (Sentences tab, Kálmán 2026-12-27, plan B): a round takes GROW_WORDS words the learner has just learned, the
// last of them one that comes next in the Words tab, and each word gets its own sentences from 2 words up to 5
// (data/sentences/grow.json: "Bebo leche." -> "No bebo leche en casa."). The direction turns with every sentence, English to
// Spanish and Spanish to English. How long the sentences are follows lib/sentenceAdapt.ts. Everything here is pure; the screen is
// components/sentences/SentenceModes.tsx. The sentences here are the Spanish ones; the Hungarian, German and English ones are in lib/sentenceSet.ts.

import growData from '@/data/sentences/grow.json';
import type { PcicItem } from '@/data/pcic';
import { isSentenceKnownIn, knownTokens, unknownTokensIn, type LearnedEntry, type ResolvedTense } from '@/lib/knownSentence';
import { learnedEntries, learnedEntryOf, tileWords } from '@/lib/sentenceCards';
import { sm2NewCard, type Sm2Card } from '@/lib/sm2';
import { firstForm } from '@/lib/pcicItemText';
import type { Adapt } from '@/lib/sentenceAdapt';

/** A sentence: the text in the learned language and its accepted translations (' / ' between the alternatives, the first is
 *  shown). `english`: the English of a sentence that is translated to another language (who it speaks about, lib/sentenceAnswers.ts). */
export type SentencePair = [target: string, source: string, english?: string];
/** 'en-es' = into the learned language, 'es-en' = out of it, whatever the pair is. */
export type Direction = 'en-es' | 'es-en';

export const GROW = growData as unknown as Record<string, SentencePair[]>;
export const GROW_WORDS = 3;
/** The next words of the level a sentence may use when the learned ones are not enough (their meaning is shown with it). */
export const SOON_WORDS = 20;
/** Of the newest learned words, the round picks from this many. */
const FRESH_POOL = 12;

// The names the sentences use: a name is never an unknown word, not even at the start of a sentence.
const NAMES: Partial<Record<ModeLang, readonly string[]>> = {
  es: ['ana', 'max', 'pablo', 'luna', 'méxico'],
  de: ['anna', 'annas', 'tom', 'toms', 'alex', 'lena', 'berlin', 'london', 'ungarn', 'deutsch'],
  // "Let's go!": no card has the word, and the sentence explains it
  en: ['anna', 'tom', 'alex', 'emma', 'berlin', 'london', 'hungary', 'german', "let's"],
};
// Hungarian names take suffixes (Annát, Budapesten), so they go through the gate as learned words.
const HU_NAMES: LearnedEntry[] = ['Anna', 'Péter', 'Budapest', 'Mexikó', 'Magyarország'].map((text) => ({ text, pos: 'noun' }));

/** The languages with sentences for the two modes. */
export type ModeLang = 'es' | 'hu' | 'de' | 'en';

export const wordCount = (sentence: string): number => tileWords(sentence).length;

export interface GrowWord {
  id: string;
  /** Not learned yet: it is one of the next words of the Words tab. */
  soon: boolean;
  steps: SentencePair[];
}

export interface GrowRound {
  v: 1;
  day: string;
  level: string;
  words: GrowWord[];
  /** The word and the sentence on screen. */
  word: number;
  step: number;
  dir: Direction;
  /** Wrong answers on the sentence on screen. */
  tries: number;
  /** After a mistake: the similar sentence asked in its place (lib/sentenceSimilar.ts). */
  alt?: SentencePair | null;
  /** The word already stepped back once: it does not grow any more in this round. */
  eased: boolean;
  /** The sentences of the word on screen that were answered right (shown above the next one). */
  built: string[];
  right: number;
  answered: number;
  /** The words with a mistake: they come first in the next round. */
  missed: string[];
  done: boolean;
}

export interface Vocabulary {
  lang: ModeLang;
  /** Everything a sentence may use with the learned words alone. */
  known: Set<string>;
  /** The same with the next SOON_WORDS words of the level. */
  wider: Set<string>;
  /** The next words of the level, each with the tokens it brings; `phrase`: the card shows several words ("how are you"). */
  soon: { id: string; tokens: Set<string>; phrase?: string }[];
}

/** The next words of the level that were not started yet, in the Words tab's order. */
export function nextWords(items: readonly PcicItem[], cards: readonly Sm2Card[]): PcicItem[] {
  const started = new Set(cards.filter((c) => c.state !== 'new').map((c) => c.itemId));
  return items.filter((i) => !started.has(i.id) && i.kind !== 'sentence');
}

export function vocabularyOf(cards: readonly Sm2Card[], items: readonly PcicItem[], findItem: (id: string) => PcicItem | undefined, unlocked: ReadonlySet<ResolvedTense> = new Set(), lang: ModeLang = 'es'): Vocabulary {
  // The present tense is what these sentences are written in: it needs no grammar lesson first.
  const tenses = new Set<ResolvedTense>([...unlocked, 'presente']);
  const names = lang === 'hu' ? HU_NAMES : [];
  const known = knownTokens(lang, { learned: [...names, ...learnedEntries(cards, lang, findItem)], tenses });
  for (const name of NAMES[lang] ?? []) known.add(name);
  const wider = new Set(known);
  const soon: Vocabulary['soon'] = [];
  for (const item of nextWords(items, cards).slice(0, SOON_WORDS)) {
    const entry = learnedEntryOf({ ...sm2NewCard(item.id), state: 'review', reps: 1 }, lang, findItem);
    if (!entry) continue;
    const tokens = knownTokens(lang, { learned: [entry], tenses });
    for (const token of tokens) wider.add(token);
    const shown = lang === 'en' ? firstForm(entry.text, lang).toLowerCase() : '';
    soon.push({ id: item.id, tokens, phrase: shown.includes(' ') || entry.text.includes(' / ') ? shown : undefined });
  }
  return { lang, known, wider, soon };
}

/** The not yet learned words of a sentence: their meaning is shown with it. */
export function newWordsIn(sentence: string, vocab: Vocabulary): string[] {
  const { lang, known, soon } = vocab;
  // read with the whole sentence: a German verb may stand apart from its prefix ("Ich stehe um sieben auf.")
  const unknown = unknownTokensIn(sentence, lang, known);
  if (unknown.length === 0) return [];
  // "okay / it is fine" does not explain the "is" of "My name is Alex."
  const text = ` ${tileWords(sentence).join(' ').toLowerCase()} `;
  const missing = soon.filter(({ phrase }) => !phrase || text.includes(` ${phrase} `)).map(({ id, tokens }) => ({ id, left: new Set(unknownTokensIn(sentence, lang, tokens)) }));
  return [...new Set(unknown.flatMap((t) => missing.find(({ left }) => !left.has(t))?.id ?? []))];
}

export interface GrowDeps {
  cards: readonly Sm2Card[];
  /** The words of the chosen level, in the Words tab's order. */
  items: readonly PcicItem[];
  vocab: Vocabulary;
  day: string;
  level: string;
  adapt: Adapt;
  /** Words missed in the last round, and the words of the last rounds. */
  missed?: readonly string[];
  recent?: readonly string[];
  data?: Record<string, SentencePair[]>;
}

/** The first sentence of a word: one word shorter than the length the learner is on, with at least one more to grow into. */
export function firstStep(steps: readonly SentencePair[], len: number): number {
  const at = steps.findIndex(([es]) => wordCount(es) >= len - 1);
  return Math.max(0, Math.min(at < 0 ? steps.length : at, steps.length - 2));
}

const firstDirection = (soon: boolean): Direction => (soon ? 'es-en' : 'en-es');

/** A fresh round, or null when no word has two sentences the learner can read. */
export function buildGrowRound({ cards, items, vocab, day, level, adapt: state, missed = [], recent = [], data = GROW }: GrowDeps): GrowRound | null {
  const inLevel = new Set(items.map((i) => i.id));
  const readable = (id: string, words: ReadonlySet<string>) => (data[id] ?? []).filter(([text]) => isSentenceKnownIn(text, vocab.lang, words));
  const newestFirst = cards
    .filter((c) => c.state !== 'new' && inLevel.has(c.itemId) && data[c.itemId])
    .sort((a, b) => (b.introducedAt ?? '').localeCompare(a.introducedAt ?? '') || (b.lastReview ?? '').localeCompare(a.lastReview ?? ''))
    .map((c) => c.itemId);
  const lately = new Set(recent);
  const back = newestFirst.filter((id) => missed.includes(id));
  const rest = newestFirst.filter((id) => !missed.includes(id));
  const unseen = rest.filter((id) => !lately.has(id));
  // the newest words first; the ones of the last rounds only when nothing else is left
  const learned = [...back, ...unseen.slice(0, FRESH_POOL), ...unseen.slice(FRESH_POOL), ...rest.filter((id) => lately.has(id))];
  const upcoming = nextWords(items, cards).filter((i) => data[i.id]).slice(0, SOON_WORDS).map((i) => i.id);

  const take = (ids: readonly string[], soon: boolean, count: number, taken: readonly GrowWord[]): GrowWord[] => {
    const out: GrowWord[] = [];
    // sentences of learned words only, then the ones that also use a word that comes soon
    for (const words of soon ? [vocab.wider] : [vocab.known, vocab.wider]) {
      for (const id of ids) {
        if (out.length >= count) return out;
        if ([...taken, ...out].some((w) => w.id === id)) continue;
        const steps = readable(id, words);
        // two cards of one word ("trinken", "ich trinke") have the same sentences: one of them is enough
        if ([...taken, ...out].some((w) => w.steps[0][0] === steps[0]?.[0])) continue;
        if (steps.length >= 2) out.push({ id, soon, steps });
      }
    }
    return out;
  };
  const next = take(upcoming, true, 1, []);
  const own = take(learned, false, GROW_WORDS - next.length, []);
  const more = take(upcoming, true, GROW_WORDS - own.length - next.length, next);
  const words = [...own, ...next, ...more];
  if (words.length === 0) return null;
  return { v: 1, day, level, words, word: 0, step: firstStep(words[0].steps, state.len), dir: firstDirection(words[0].soon), tries: 0, eased: false, built: [], right: 0, answered: 0, missed: [], done: false };
}

export const currentGrowWord = (round: GrowRound): GrowWord | undefined => (round.done ? undefined : round.words[round.word]);
export const currentGrowPair = (round: GrowRound): SentencePair | undefined => {
  const step = currentGrowWord(round)?.steps[round.step];
  return step && (round.alt ?? step);
};

const flip = (dir: Direction): Direction => (dir === 'en-es' ? 'es-en' : 'en-es');

/**
 * The sentence on screen was answered. `state` = the length AFTER this answer (lib/sentenceAdapt.ts).
 *   right          the sentence grows: the next longer one; after a mistake only one of the same length, never a harder one
 *   wrong, first   `similar`: another sentence with the missed word in it (the same one again when there is none)
 *   wrong, again   a shorter sentence of the word once, then the next word
 */
export function answerGrow(round: GrowRound, right: boolean, state: Adapt, similar: SentencePair | null = null): GrowRound {
  const word = currentGrowWord(round);
  const pair = currentGrowPair(round);
  if (!word || !pair) return round;
  const size = wordCount(word.steps[round.step][0]);
  const counted = { ...round, answered: round.answered + 1, right: round.right + (right ? 1 : 0), missed: right || round.missed.includes(word.id) ? round.missed : [...round.missed, word.id] };
  const goTo = (step: number, extra: Partial<GrowRound> = {}): GrowRound => ({ ...counted, step, tries: 0, alt: null, dir: flip(round.dir), ...extra });
  const nextWord = (): GrowRound => {
    const at = round.word + 1;
    const next = round.words[at];
    if (!next) return { ...counted, tries: 0, alt: null, done: true };
    return { ...counted, alt: null, word: at, step: firstStep(next.steps, state.len), dir: next.soon ? 'es-en' : flip(round.dir), tries: 0, eased: false, built: [] };
  };
  if (!right) {
    if (round.tries === 0) return { ...counted, tries: 1, alt: similar };
    const shorter = word.steps.findLastIndex(([es]) => wordCount(es) < size);
    return !round.eased && shorter >= 0 ? goTo(shorter, { eased: true }) : nextWord();
  }
  const built = round.built.includes(pair[0]) ? round.built : [...round.built, pair[0]];
  if (round.eased) return nextWord();
  const at = word.steps.findIndex(([es], i) => i > round.step && (round.tries > 0 ? wordCount(es) === size : wordCount(es) > size));
  return at < 0 ? nextWord() : goTo(at, { built });
}

/** How far the round is: the words done out of all of them. */
export const growProgress = (round: GrowRound): { done: number; total: number } => ({ done: round.done ? round.words.length : round.word, total: round.words.length });

/** A sentence as it was saved (the English of the third place is optional). */
export const isPair = (x: unknown): x is SentencePair => Array.isArray(x) && (x.length === 2 || x.length === 3) && x.every((part) => typeof part === 'string');

/** A saved round that can go on today, or null. */
export function parseGrowRound(raw: unknown, day: string, level: string): GrowRound | null {
  const r = raw as Partial<GrowRound> | null;
  if (typeof r !== 'object' || r === null || r.v !== 1 || r.day !== day || r.level !== level || r.done !== false) return null;
  if (!Array.isArray(r.words) || !Array.isArray(r.built) || !Array.isArray(r.missed)) return null;
  if (!r.words.every((w) => typeof w?.id === 'string' && Array.isArray(w.steps) && w.steps.every(isPair))) return null;
  if (r.alt && !isPair(r.alt)) return null;
  const word = r.words[r.word ?? -1];
  if (!word?.steps[r.step ?? -1] || (r.dir !== 'en-es' && r.dir !== 'es-en')) return null;
  return r as GrowRound;
}
