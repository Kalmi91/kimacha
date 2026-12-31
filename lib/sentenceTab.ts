// The Sentences tab (spec HAROM-JATEK.md 3): which sentences are on offer, in which order, and what a
// typed sentence earns. Pure queue logic plus one DB step (recordTypedWords).
//
// Source = the example sentences of the corpus (what the Words tab's sentence cards used). The "never an
// unknown word in a sentence" gate is the existing one (lib/knownSentence.ts), only run once over a
// prebuilt token set instead of per sentence.

import type { PcicItem, PcicTarget } from '@/data/pcic';
import { atOnce } from '@/lib/inSlices';
import { detachedPrefixes, isSentenceKnownIn, knownTokens, ownerKeys, sentenceTokens, type ResolvedTense } from '@/lib/knownSentence';
import { recordPracticeResult } from '@/lib/practice/halfStep';
import { learnedEntryOf, learnerLevel, sentenceLevel, sentencePair, tileWords } from '@/lib/sentenceCards';
import { chunksFor, type SentenceChunk } from '@/lib/sentenceChunks';
import type { Ladder, Rung } from '@/lib/sentenceLadder';
import type { WordVerdict } from '@/lib/sentenceTyping';
import { mulberry32 } from '@/lib/shuffle';
import type { Sm2Card } from '@/lib/sm2';

/** How many sentences one round has; every one of them gets the whole step list (lib/sentencePick.ts, lib/sentenceSteps.ts). */
export const SENTENCE_ROUND_SIZE = 5;

export interface SentenceEntry {
  /** The item whose example sentence this is. */
  itemId: string;
  /** The prompt, in the source language. */
  source: string;
  /** The sentence to build and type, in the target language. */
  target: string;
  /** Number of tiles (difficulty for now, spec 3.3: tense and structure come later). */
  wordCount: number;
  /** The learned cards whose word the sentence uses: the typing is graded per card (lib/sentenceTyping.ts). */
  wordIds: string[];
  /** At least one of those words is due for review today. */
  due: boolean;
  /** The due ones among `wordIds`: a sentence with more of them is offered first. */
  dueIds: string[];
  /** The oldest last review (YYYY-MM-DD, '' = never) among the learned cards: older = less fresh = offered first. */
  staleness: string;
  /** Per learned card, the words of the sentence it owns (lowercase tokens): what the typed answer is matched on. */
  slots: Array<{ id: string; words: string[] }>;
  /** The sentence split into parts to build one by one before the whole (data/sentences/chunks.json); absent = no split. */
  chunks?: SentenceChunk[];
  /** The rung of the ladder this sentence plays in its round (lib/sentenceLadder.ts); absent = rung 1. */
  rung?: Rung;
  /**
   * Set on an entry that starts with a word card (lib/sentenceNewWord.ts, FB564): `itemId` is the new word, `source`/`target`
   * its own example sentence, or '' when the word has none yet that is made of known words (then the card is the whole entry).
   */
  newWord?: true;
  /**
   * Set on a sentence from the learner's own mistakes (lib/sentenceMistakes.ts, beta sentenceMistakes): `itemId` is then
   * the mistake card's id, `source` its English, `target` the right Spanish, `wrong` the faulty sentence they wrote.
   * Such an entry owns no learned words (`wordIds` empty). Saved with the round, so it stays a mistake step on reload.
   */
  mistake?: { wrong: string };
}

export interface SentenceQueueDeps {
  target: PcicTarget;
  cards: Iterable<Sm2Card>;
  tenses?: ReadonlySet<ResolvedTense>;
  items: Iterable<PcicItem>;
  findItem: (id: string) => PcicItem | undefined;
  /** German: the deck level of an item, for the grammar level the learner has reached (the tenses a sentence may use). */
  levelOf?: (id: string) => string | undefined;
  today: string;
  /** Sentences already done (by sentenceKey), left out. */
  done?: ReadonlySet<string>;
  /** The ladder (lib/sentenceLadder.ts): a learned sentence is left out for good, any other gets the rung it plays next. */
  ladder?: Ladder;
  /** Card ids to practise now (the `focus` route parameter): sentences with more of them come first. */
  focus?: ReadonlySet<string>;
  /** The cards worked up before (deckSteps): for one sentence after the other from the same cards. */
  deck?: SentenceDeck;
  /** Seeds the order of equal-priority sentences (FB587: a fresh round each time); absent = the old fixed order (fewer words first). */
  seed?: number;
  /** Sentence keys of the last rounds (lib/sentenceRecent.ts): after every non-recent sentence of the same priority. */
  recent?: ReadonlySet<string>;
}

/** The same sentence under several items counts once: lowercase target text. */
export function sentenceKey(entry: Pick<SentenceEntry, 'target'>): string {
  return entry.target.trim().toLowerCase();
}

export function isDueCard(card: Sm2Card, today: string): boolean {
  return (card.state === 'review' || card.state === 'learning') && card.due !== '' && card.due <= today;
}

/** The learned cards as the sentences need them. */
export interface SentenceDeck {
  level: ReturnType<typeof learnerLevel> | undefined;
  /** The gate's token set. */
  known: ReadonlySet<string>;
  /** Which learned cards own which token (a half goes to the owners). */
  owners: ReadonlyMap<string, string[]>;
  dueIds: ReadonlySet<string>;
  lastReviews: ReadonlyMap<string, string>;
}

/** Works up the cards, one at a step: with a few thousand learned words it takes a phone about half a second (lib/inSlices.ts). */
export function* deckSteps({ target, cards: cardsIn, tenses, findItem, levelOf, today }: Pick<SentenceQueueDeps, 'target' | 'cards' | 'tenses' | 'findItem' | 'levelOf' | 'today'>): Generator<void, SentenceDeck> {
  const cards = [...cardsIn];
  const level = target === 'de' ? learnerLevel(cards, levelOf) : undefined;
  const free = knownTokens(target, { learned: [], tenses, level });
  const known = new Set(free);
  const owners = new Map<string, string[]>();
  const dueIds = new Set<string>();
  const lastReviews = new Map<string, string>();
  for (const card of cards) {
    const entry = learnedEntryOf(card, target, findItem);
    if (!entry) continue;
    yield;
    if (isDueCard(card, today)) dueIds.add(card.itemId);
    lastReviews.set(card.itemId, card.lastReview ?? '');
    const own = knownTokens(target, { learned: [entry], tenses, level });
    // A card made only of free words ("de") owns them; otherwise ("el libro") the free words are nobody's.
    const hasOwnToken = [...own].some((tok) => !free.has(tok));
    for (const tok of own) {
      known.add(tok);
      if (hasOwnToken && free.has(tok)) continue;
      const list = owners.get(tok);
      if (list) list.push(card.itemId);
      else owners.set(tok, [card.itemId]);
    }
  }
  return { level, known, owners, dueIds, lastReviews };
}

/**
 * Every sentence the learner may see: all its words learned (or free). Order: the most `focus` cards, then the
 * most due words, then the least fresh review, then the ones not played in the last rounds, then (with a `seed`) a seeded
 * random order, or without one fewer words (stable on the corpus order).
 */
export function buildSentenceQueue(deps: SentenceQueueDeps): SentenceEntry[] {
  const { target, items, levelOf, done, ladder, focus, seed, recent } = deps;
  const { level, known, owners, dueIds, lastReviews } = deps.deck ?? atOnce(deckSteps(deps));

  const seen = new Set<string>();
  const out: SentenceEntry[] = [];
  for (const item of items) {
    const pair = sentencePair(item, target);
    if (!pair) continue;
    const key = sentenceKey(pair);
    const stage = ladder?.get(key);
    if (seen.has(key) || done?.has(key) || stage === 'learned') continue;
    seen.add(key);
    if (!isSentenceKnownIn(pair.target, target, known, level && sentenceLevel(level, item.id, levelOf))) continue;
    const owned = new Map<string, string[]>();
    const prefixes = target === 'de' ? detachedPrefixes(pair.target) : new Set<string>();
    for (const tok of sentenceTokens(pair.target, target)) {
      for (const id of ownerKeys(tok, target, prefixes).flatMap((key) => owners.get(key) ?? [])) {
        const words = owned.get(id);
        if (!words) owned.set(id, [tok]);
        else if (!words.includes(tok)) words.push(tok);
      }
    }
    const wordIds = [...owned.keys()];
    const due = wordIds.filter((id) => dueIds.has(id));
    const chunks = chunksFor(item.id, target, pair.target);
    out.push({
      itemId: item.id,
      source: pair.source,
      target: pair.target,
      wordCount: tileWords(pair.target).length,
      wordIds,
      due: due.length > 0,
      dueIds: due,
      staleness: wordIds.map((id) => lastReviews.get(id) ?? '').sort()[0] ?? '',
      slots: [...owned].map(([id, words]) => ({ id, words })),
      ...(chunks ? { chunks } : {}),
      ...(stage === 2 || stage === 3 ? { rung: stage } : {}),
    });
  }
  const rng = seed === undefined ? undefined : mulberry32(seed);
  const isRecent = (e: SentenceEntry) => (recent?.has(sentenceKey(e)) ? 1 : 0);
  const focusHits = (e: SentenceEntry) => (focus ? e.wordIds.filter((id) => focus.has(id)).length : 0);
  return out
    .map((entry, index) => ({ entry, index, r: rng ? rng() : 0 }))
    .sort(
      (a, b) =>
        focusHits(b.entry) - focusHits(a.entry) ||
        b.entry.dueIds.length - a.entry.dueIds.length ||
        (a.entry.staleness < b.entry.staleness ? -1 : a.entry.staleness > b.entry.staleness ? 1 : 0) ||
        isRecent(a.entry) - isRecent(b.entry) ||
        (rng ? a.r - b.r : a.entry.wordCount - b.entry.wordCount) ||
        a.index - b.index,
    )
    .map((x) => x.entry);
}

/** The queue after the head sentence was answered: right = gone, wrong = back at the end (spec 3.6). */
export function afterSentence(queue: readonly SentenceEntry[], correct: boolean): SentenceEntry[] {
  const [head, ...rest] = queue;
  if (!head) return [];
  return correct ? rest : [...rest, head];
}

/**
 * The typed sentence, word by word (spec 5.1, Kálmán 2026-10-12): a learned word typed right gets one half, even when
 * the rest of the sentence is wrong; a DUE word typed wrong (or missing) counts as a wrong typed answer. One result per
 * word however often it occurs. XP is awarded per sentence by the screen (lib/xpAward.ts).
 * Returns how many words got a half / a wrong typed answer (a word with no card yet is skipped).
 */
export async function recordTypedWords(
  verdicts: readonly WordVerdict[],
  today?: string,
  ahead = false,
): Promise<{ right: number; wrong: number }> {
  let right = 0;
  let wrong = 0;
  const seen = new Set<string>();
  for (const v of verdicts) {
    if (seen.has(v.id)) continue;
    seen.add(v.id);
    if (v.right) {
      const outcome = ahead ? await recordPracticeResult(v.id, 'correct', today, true) : today === undefined ? await recordPracticeResult(v.id, 'correct') : await recordPracticeResult(v.id, 'correct', today);
      if (outcome) right++;
    } else if (v.due) {
      const outcome = today === undefined ? await recordPracticeResult(v.id, 'wrongTyped') : await recordPracticeResult(v.id, 'wrongTyped', today);
      if (outcome) wrong++;
    }
  }
  return { right, wrong };
}
