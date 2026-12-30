// The sentences of the running sentences and the conversation for a language pair: Spanish from English (data/sentences/grow.json,
// talks.json, similar.json; at B1 grow-b1.json and talks-b1.json) and Hungarian from English or Spanish (grow-hu.json, talks-hu.json, at B1 grow-hu-b1.json
// and talks-hu-b1.json: the Hungarian text, its English and its Spanish), German and English from any of the other
// languages (modesDeEn.ts: one text in four languages for all six pairs). Any other pair has none, and the Sentences tab shows the ladder there.

import type { Lang } from '@/lib/languagePair';
import { PCIC_LEVELS, getPcicTarget, pcicItemsForLevel, type PcicLevel } from '@/data/pcic';
import grammarEs from '@/data/sentences/grammar-es.json';
import growB1 from '@/data/sentences/grow-b1.json';
import growHu from '@/data/sentences/grow-hu.json';
import growHuB1 from '@/data/sentences/grow-hu-b1.json';
import { modesDeEn, type SharedRow } from '@/data/sentences/modesDeEn';
import talksB1 from '@/data/sentences/talks-b1.json';
import talksHu from '@/data/sentences/talks-hu.json';
import talksHuB1 from '@/data/sentences/talks-hu-b1.json';
import { exampleIn } from '@/lib/pcicItemText';
import { MAX_WORDS, MIN_WORDS } from '@/lib/sentenceAdapt';
import { acceptedAnswers, hungarianOrders, shownHungarian, withArticle } from '@/lib/sentenceAnswers';
import { sentencesOf, type GrammarTopic, type TopicId } from '@/lib/sentenceGrammar';
import { GROW, wordCount, type ModeLang, type SentencePair } from '@/lib/sentenceGrow';
import { ALL_PAIRS, TALKS, sameMeaning, type Talk } from '@/lib/sentenceTalk';

/** The levels the sentences are written for. */
export const MODE_LEVELS: readonly PcicLevel[] = PCIC_LEVELS.slice(0, 3);

export interface SentenceSet {
  target: ModeLang;
  source: Lang;
  /** Who the learner talks to in the conversation. */
  partner: string;
  grow: Record<string, SentencePair[]>;
  talks: readonly Talk[];
  /** The sentences that practise a pair of forms, by side (lib/sentenceGrammar.ts). */
  grammar: (topic: GrammarTopic) => Record<string, SentencePair[]>;
  /** Where the similar sentence after a mistake comes from. */
  pairs: readonly SentencePair[];
  /** Every right way to write `text`, itself first (' / ' between them); `shown` is the translation on screen. */
  accepted: (text: string, shown: string) => string;
  /** The answers are checked by the wider rules (lib/sentenceAnswers.ts). */
  wide?: boolean;
}

// The other correct ways to write a sentence stand after it in the data (' / '); only the first one is shown.
type Orders = Map<string, string[]>;
function firstOf(orders: Orders, text: string): string {
  const [shown, ...others] = acceptedAnswers(text);
  if (others.length > 0) orders.set(shown, [...(orders.get(shown) ?? []), ...others]);
  return shown;
}
const acceptedIn = (pairs: readonly SentencePair[], orders: Orders) => (text: string, shown: string) =>
  [...new Set(acceptedAnswers(sameMeaning(text, shown, pairs)).flatMap((one) => [one, ...(orders.get(one) ?? [])]))].join(' / ');
const linesOf = (grow: Record<string, SentencePair[]>, talks: readonly Talk[]): SentencePair[] => [...Object.values(grow).flat(), ...talks.flatMap((talk) => talk.turns.flatMap((turn) => turn.lines))];

/** The sentences of a topic, looked up among all of the set the first time it is practised. */
function grammarFrom(grow: Record<string, SentencePair[]>): SentenceSet['grammar'] {
  const found = new Map<TopicId, Record<string, SentencePair[]>>();
  return (topic) => {
    const sides = found.get(topic.id) ?? sentencesOf(topic, Object.values(grow).flat());
    found.set(topic.id, sides);
    return sides;
  };
}

/** The short example sentences of the word cards are also asked after a mistake. */
function withExamples(pairs: SentencePair[], grow: Record<string, SentencePair[]>, target: Lang, source: Lang): SentencePair[] {
  const written = new Set(pairs.map(([text]) => text));
  const levels = MODE_LEVELS.map((level) => pcicItemsForLevel(level)).filter((items) => items.some((i) => grow[i.id]));
  for (const item of levels.flat()) {
    const [text, shown] = [exampleIn(item, target)?.trim(), exampleIn(item, source)?.trim()];
    if (!text || !shown || written.has(text) || wordCount(text) < MIN_WORDS || wordCount(text) > MAX_WORDS) continue;
    written.add(text);
    pairs.push([text, shown, item.exampleEn]);
  }
  return pairs;
}

function spanish(): SentenceSet {
  const orders: Orders = new Map();
  const first = (rows: SentencePair[]) => rows.map(([text, english]): SentencePair => [firstOf(orders, text), english]);
  const grow = Object.fromEntries(Object.entries(growB1 as unknown as Record<string, SentencePair[]>).map(([id, rows]) => [id, first(rows)]));
  const talks = (talksB1 as unknown as Talk[]).map((talk) => ({ ...talk, turns: talk.turns.map((turn) => ({ ...turn, lines: first(turn.lines) })) }));
  const written = Object.fromEntries(
    Object.entries(grammarEs as unknown as Record<string, { sides: Record<string, SentencePair[]> }>).map(([id, { sides }]) => [id, Object.fromEntries(Object.entries(sides).map(([side, rows]) => [side, first(rows)]))]),
  );
  const pairs = [...ALL_PAIRS, ...linesOf(grow, talks), ...Object.values(written).flatMap((sides) => Object.values(sides).flat())];
  return { target: 'es', source: 'en', partner: 'Ana', grow: { ...GROW, ...grow }, talks: [...TALKS, ...talks], grammar: (topic) => written[topic.id], pairs, accepted: acceptedIn(pairs, orders) };
}

type HuRow = [hu: string, en: string, es: string];
interface HuTalk {
  id: string;
  level: string;
  title: [en: string, es: string];
  turns: { who: 'ana' | 'me'; lines: HuRow[] }[];
}

function hungarianFrom(source: 'en' | 'es'): SentenceSet {
  // The other correct word orders of a sentence stand after it in the data, or its parts are marked; only the first one is shown.
  const orders: Orders = new Map();
  const pairOfRow = ([hu, en, es]: HuRow): SentencePair => {
    const written = acceptedAnswers(hu);
    const text = shownHungarian(written[0]);
    const others = written[0] === text ? written.slice(1) : written;
    orders.set(text, [...(orders.get(text) ?? []), ...others]);
    return [text, source === 'en' ? en : es, acceptedAnswers(en)[0]];
  };
  const grow = Object.fromEntries(Object.entries({ ...growHu, ...growHuB1 } as unknown as Record<string, HuRow[]>).map(([id, rows]) => [id, rows.map(pairOfRow)]));
  const talks = ([...talksHu, ...talksHuB1] as unknown as HuTalk[]).map((talk) => ({
    ...talk,
    title: talk.title[source === 'en' ? 0 : 1],
    turns: talk.turns.map((turn) => ({ ...turn, lines: turn.lines.map(pairOfRow) })),
  }));
  const pairs = withExamples(linesOf(grow, talks), grow, 'hu', source);
  const accepted = (text: string, shown: string) => [...new Set(acceptedAnswers(sameMeaning(text, shown, pairs)).flatMap((one) => [one, ...[one, ...(orders.get(one) ?? [])].flatMap((form) => withArticle(form, shown)).flatMap(hungarianOrders)]))].join(' / ');
  return { target: 'hu', source, partner: 'Anna', grow, talks, grammar: grammarFrom(grow), pairs, accepted };
}

// ---- German and English ----

const COLUMNS: readonly Lang[] = ['de', 'en', 'hu', 'es'];

/** What stands after ' /+ ' is right only between English and another language: "you" is du, Sie and ihr. */
const columnOf = (text: string, withEnglish: boolean): string => (withEnglish ? text.replace(' /+ ', ' / ') : text.split(' /+ ')[0]);

const GENDER: Partial<Record<Lang, readonly (readonly [string, string])[]>> = {
  de: [['er', 'sie'], ['sein', 'ihr'], ['seine', 'ihre'], ['seinem', 'ihrem'], ['seinen', 'ihren'], ['seiner', 'ihrer']],
  en: [['he', 'she'], ["he's", "she's"], ['his', 'her']],
};
/** Hungarian does not say if it is he or she, and Spanish "su" and a verb alone do not either: then both are right. */
function eitherGender(text: string, target: ModeLang, source: Lang, shown: string): string[] {
  const open = source === 'hu' || (source === 'es' && !/(^|[\s¿¡])(él|ella)([\s,.!?]|$)|\b(está|es) \p{L}+[oa][.!?]/iu.test(shown));
  if (!open || /\b(Tom|Anna|Alex)/.test(text)) return [];
  const others = new Map((GENDER[target] ?? []).flatMap(([m, f]) => [[m, f], [f, m]] as const));
  const one = text.replace(/[\p{L}']+/gu, (word) => {
    // "Sie" inside a sentence is the polite you, and "Sind sie ...?" are several people
    const other = others.get(word.toLowerCase());
    if (!other || /^(sind|haben|reisen)\b/i.test(text)) return word;
    return /^\p{Lu}/u.test(word) ? other[0].toUpperCase() + other.slice(1) : other;
  });
  return one === text ? [] : [one];
}

/** Hungarian says "szeret" for liking and for loving. */
const LOVE: Record<'de' | 'en', readonly (readonly [RegExp, string])[]> = {
  de: [[/\b(Tom|Anna|Vater) mag\b/, '$1 liebt'], [/\bmag\b/, 'liebe'], [/\bMagst\b/, 'Liebst']],
  en: [[/\blike(?=s?\b)/, 'love']],
};
const loving = (text: string, target: 'de' | 'en', source: Lang, shown: string): string[] =>
  source === 'hu' && /\bszeret(em|i|ed)?\b/i.test(shown) ? LOVE[target].filter(([from]) => from.test(text)).slice(0, 1).map(([from, to]) => text.replace(from, to)) : [];

function sharedFrom(target: 'de' | 'en', source: Lang): SentenceSet {
  const data = modesDeEn();
  const [to, from] = [COLUMNS.indexOf(target), COLUMNS.indexOf(source)];
  const withEnglish = target === 'en' || source === 'en';
  const orders: Orders = new Map();
  const pairOfRow = (row: SharedRow): SentencePair => [firstOf(orders, columnOf(row[to], withEnglish)), columnOf(row[from], withEnglish), acceptedAnswers(row[1])[0]];
  const grow: Record<string, SentencePair[]> = {};
  for (const group of data.grow) {
    const rows = group.rows.map(pairOfRow);
    for (const [id, own] of Object.entries(group[target])) grow[id] = own.map((at) => rows[at]);
  }
  const talks = data.talks.map((talk): Talk => ({
    ...talk,
    title: talk.title[from],
    // the longer version of a line may be too long in one of the languages
    turns: talk.turns.map((rows, i) => ({ who: i % 2 === 0 ? 'ana' : 'me', lines: rows.map(pairOfRow).filter(([text], at) => at === 0 || wordCount(text) <= MAX_WORDS) })),
  }));
  const pairs = withExamples(linesOf(grow, talks), grow, target, source);
  const listed = acceptedIn(pairs, orders);
  const accepted = (text: string, shown: string) => {
    // "Esik az eső." and "Esik az eső?" differ in the mark alone
    const all = acceptedAnswers(listed(text, shown)).filter((one) => one.includes('?') === text.includes('?'));
    return [...new Set([...all, ...all.flatMap((one) => [...eitherGender(one, target, source, shown), ...loving(one, target, source, shown)])])].join(' / ');
  };
  return { target, source, partner: target === 'de' ? 'Lena' : 'Emma', grow, talks, grammar: grammarFrom(grow), pairs, accepted, wide: true };
}

let spanishSet: SentenceSet | undefined;
const made = new Map<string, SentenceSet>();

function make(target: Lang, source: Lang): SentenceSet | null {
  if (target === 'hu') return source === 'en' || source === 'es' ? hungarianFrom(source) : null;
  return (target === 'de' || target === 'en') && source !== target ? sharedFrom(target, source) : null;
}

/** The sentences of a pair, or null when none are written for it. The pair's deck is the loaded one (data/pcic.ts). */
export function sentenceSetFor(target: Lang, source: Lang): SentenceSet | null {
  if (target === 'es') return source === 'en' ? (spanishSet ??= spanish()) : null;
  const key = `${source} ${target}`;
  const set = made.get(key) ?? make(target, source);
  if (set && getPcicTarget() === target) made.set(key, set);
  return set;
}
