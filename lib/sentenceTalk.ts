// The conversation (Sentences tab, Kálmán 2026-12-27, plan C): a short talk with Ana. Her line is translated to English, the
// learner's answer is written in Spanish from the English, in turns. Every line has a short and a longer version
// (data/sentences/talks.json) and lib/sentenceAdapt.ts decides which one comes. Pure; the screen is
// components/sentences/SentenceModes.tsx.

import similarData from '@/data/sentences/similar.json';
import talkData from '@/data/sentences/talks.json';
import { atOnce } from '@/lib/inSlices';
import { isKnownWord, sentenceTokens } from '@/lib/knownSentence';
import type { Adapt } from '@/lib/sentenceAdapt';
import { acceptedAnswers } from '@/lib/sentenceAnswers';
import { GROW, isPair, wordCount, type Direction, type SentencePair, type Vocabulary } from '@/lib/sentenceGrow';

export interface TalkTurn {
  who: 'ana' | 'me';
  /** The short version first. */
  lines: SentencePair[];
}

export interface Talk {
  id: string;
  level: string;
  title: string;
  turns: TalkTurn[];
}

export const TALKS = talkData as unknown as Talk[];

export interface TalkRound {
  v: 1;
  day: string;
  level: string;
  talkId: string;
  /** The line chosen for every turn so far, the last one is on screen. */
  lines: number[];
  tries: number;
  /** After a mistake: the similar sentence asked before the talk goes on (lib/sentenceSimilar.ts). */
  alt?: SentencePair | null;
  right: number;
  answered: number;
  done: boolean;
}

export const findTalk = (id: string, talks: readonly Talk[] = TALKS): Talk | undefined => talks.find((t) => t.id === id);

/** The longest version that is not longer than the learner's length (the short one when both are). */
export function lineFor(turn: TalkTurn, len: number): number {
  const at = turn.lines.findLastIndex(([es]) => wordCount(es) <= len);
  return Math.max(0, at);
}

/** The words of a talk that the learner does not know yet. */
function unknownIn(talk: Talk, vocab: Vocabulary): number {
  const tokens = new Set(talk.turns.flatMap((t) => t.lines.flatMap(([es]) => sentenceTokens(es, vocab.lang))));
  return [...tokens].filter((t) => !isKnownWord(t, vocab.lang, vocab.known)).length;
}

/** The next talk of the level: one that was not played lately, with the fewest unknown words (equals in the order of the data). */
export function pickTalk(level: string, vocab: Vocabulary, recent: readonly string[], talks: readonly Talk[] = TALKS): Talk | undefined {
  const own = talks.filter((t) => t.level === level);
  const unplayed = own.filter((t) => !recent.includes(t.id));
  // all played: the one played longest ago
  if (unplayed.length === 0) return [...own].sort((a, b) => recent.lastIndexOf(a.id) - recent.lastIndexOf(b.id))[0];
  return unplayed.map((talk) => ({ talk, n: unknownIn(talk, vocab) })).sort((a, b) => a.n - b.n)[0].talk;
}

export function startTalk(talk: Talk, day: string, state: Adapt): TalkRound {
  return { v: 1, day, level: talk.level, talkId: talk.id, lines: [lineFor(talk.turns[0], state.len)], tries: 0, right: 0, answered: 0, done: false };
}

export function currentLine(round: TalkRound, talk: Talk): { turn: TalkTurn; pair: SentencePair; dir: Direction } | undefined {
  if (round.done) return undefined;
  const at = round.lines.length - 1;
  const turn = talk.turns[at];
  return turn ? { turn, pair: round.alt ?? turn.lines[round.lines[at]], dir: turn.who === 'ana' ? 'es-en' : 'en-es' } : undefined;
}

/** The lines before the one on screen (all of them once the talk is over; with a similar sentence on screen the missed line too). */
export function spokenLines(round: TalkRound, talk: Talk): { who: TalkTurn['who']; es: string }[] {
  return (round.done || round.alt ? round.lines : round.lines.slice(0, -1)).map((line, i) => ({ who: talk.turns[i].who, es: talk.turns[i].lines[line][0] }));
}

/** The line on screen was answered: a first mistake asks `similar` (the same line again when there is none), then the talk goes on either way. `state` = the length after this answer. */
export function answerTalk(round: TalkRound, talk: Talk, right: boolean, state: Adapt, similar: SentencePair | null = null): TalkRound {
  if (round.done) return round;
  const counted = { ...round, answered: round.answered + 1, right: round.right + (right ? 1 : 0) };
  if (!right && round.tries === 0) return { ...counted, tries: 1, alt: similar };
  const next = talk.turns[round.lines.length];
  if (!next) return { ...counted, tries: 0, alt: null, done: true };
  return { ...counted, tries: 0, alt: null, lines: [...round.lines, lineFor(next, state.len)] };
}

/** A saved talk that can go on today, or null. */
export function parseTalkRound(raw: unknown, day: string, level: string, talks: readonly Talk[] = TALKS): TalkRound | null {
  const r = raw as Partial<TalkRound> | null;
  if (typeof r !== 'object' || r === null || r.v !== 1 || r.day !== day || r.level !== level || r.done !== false) return null;
  const talk = typeof r.talkId === 'string' ? findTalk(r.talkId, talks) : undefined;
  if (!talk || !Array.isArray(r.lines) || r.lines.length === 0 || r.lines.length > talk.turns.length) return null;
  if (!r.lines.every((line, i) => talk.turns[i].lines[line])) return null;
  if (r.alt && !isPair(r.alt)) return null;
  return r as TalkRound;
}

const plain = (source: string): string => source.toLowerCase().replace(/[^\p{L}' ]/gu, '').trim();
const bySource = new WeakMap<readonly SentencePair[], Map<string, string[]>>();

/** Every sentence of the two modes: the growing ones, the talks and the similar ones asked after a mistake. */
export const ALL_PAIRS: readonly SentencePair[] = [...Object.values(GROW).flat(), ...TALKS.flatMap((t) => t.turns.flatMap((turn) => turn.lines)), ...(similarData as unknown as SentencePair[])];

/** Sorts the sentences by their translations, one at a step (lib/inSlices.ts). */
export function* meaningSteps(pairs: readonly SentencePair[]): Generator<void, Map<string, string[]>> {
  const table = new Map<string, string[]>();
  for (const [target, translations] of pairs) {
    for (const one of acceptedAnswers(translations)) {
      const key = plain(one);
      const list = table.get(key);
      if (list) list.push(target);
      else table.set(key, [target]);
    }
    yield;
  }
  bySource.set(pairs, table);
  return table;
}

/** Every sentence of `pairs` with this translation among its own, `text` first (' / ' between them):
 *  "I'm not well." asks for "Estoy mal.", and "No estoy bien." says the same. */
export function sameMeaning(text: string, source: string, pairs: readonly SentencePair[] = ALL_PAIRS): string {
  const table = bySource.get(pairs) ?? atOnce(meaningSteps(pairs));
  return [...new Set([text, ...(table.get(plain(source)) ?? [])])].join(' / ');
}
