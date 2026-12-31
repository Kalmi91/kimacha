// The sentences of the word cards (data/sentences/grow.json: each word has its own, from 2 words up to 5: "Bebo leche." -> "No bebo
// leche en casa.") and the vocabulary that decides which of them a learner can read. The running sentences (lib/sentenceStream.ts)
// and the conversation (lib/sentenceTalk.ts) are built from them. Pure. The sentences here are the Spanish ones; the Hungarian, German
// and English ones are in lib/sentenceSet.ts.

import growData from '@/data/sentences/grow.json';
import type { PcicItem } from '@/data/pcic';
import { isLearnedCard, knownTokens, unknownTokensIn, type LearnedEntry, type ResolvedTense } from '@/lib/knownSentence';
import { learnedEntries, learnedEntryOf, tileWords } from '@/lib/sentenceCards';
import { sm2NewCard, type Sm2Card } from '@/lib/sm2';
import { firstForm } from '@/lib/pcicItemText';

/** A sentence: the text in the learned language and its accepted translations (' / ' between the alternatives, the first is
 *  shown). `english`: the English of a sentence that is translated to another language (who it speaks about, lib/sentenceAnswers.ts). */
export type SentencePair = [target: string, source: string, english?: string];
/** 'en-es' = into the learned language, 'es-en' = out of it, whatever the pair is. */
export type Direction = 'en-es' | 'es-en';

export const GROW = growData as unknown as Record<string, SentencePair[]>;
/** The next words of the level a sentence may use when the learned ones are not enough (their meaning is shown with it). */
export const SOON_WORDS = 20;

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

/** `before`: the vocabulary of other cards, with the same tenses and language: when all their words are learned here too, only the new ones are worked up. */
export function vocabularyOf(
  cards: readonly Sm2Card[],
  items: readonly PcicItem[],
  findItem: (id: string) => PcicItem | undefined,
  unlocked: ReadonlySet<ResolvedTense> = new Set(),
  lang: ModeLang = 'es',
  before?: { cards: readonly Sm2Card[]; vocab: Vocabulary },
): Vocabulary {
  // The present tense is what these sentences are written in: it needs no grammar lesson first.
  const tenses = new Set<ResolvedTense>([...unlocked, 'presente']);
  const names = lang === 'hu' ? HU_NAMES : [];
  const own = cards.filter(isLearnedCard);
  const had = new Set(before?.cards.filter(isLearnedCard).map((c) => c.itemId));
  const added = own.filter((c) => !had.has(c.itemId));
  const part = before && own.length - added.length === had.size;
  const learned = [...names, ...learnedEntries(part ? added : own, lang, findItem)];
  const known = new Set(part ? before.vocab.known : undefined);
  if (!part || learned.length > names.length) for (const token of knownTokens(lang, { learned, tenses })) known.add(token);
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

/** A sentence as it was saved (the English of the third place is optional). */
export const isPair = (x: unknown): x is SentencePair => Array.isArray(x) && (x.length === 2 || x.length === 3) && x.every((part) => typeof part === 'string');
