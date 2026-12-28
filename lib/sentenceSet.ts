// The sentences of the growing sentence and the conversation for a language pair: Spanish from English (data/sentences/grow.json,
// talks.json, similar.json; at B1 grow-b1.json and talks-b1.json) and Hungarian from English or Spanish (grow-hu.json, talks-hu.json, at B1 grow-hu-b1.json
// and talks-hu-b1.json: the Hungarian text, its English and its Spanish). Any other pair has none, and the Sentences tab shows the ladder there.

import type { Lang } from '@/lib/languagePair';
import { PCIC_LEVELS, getPcicTarget, pcicItemsForLevel, type PcicLevel } from '@/data/pcic';
import growB1 from '@/data/sentences/grow-b1.json';
import growHu from '@/data/sentences/grow-hu.json';
import growHuB1 from '@/data/sentences/grow-hu-b1.json';
import talksB1 from '@/data/sentences/talks-b1.json';
import talksHu from '@/data/sentences/talks-hu.json';
import talksHuB1 from '@/data/sentences/talks-hu-b1.json';
import { exampleIn } from '@/lib/pcicItemText';
import { MAX_WORDS, MIN_WORDS } from '@/lib/sentenceAdapt';
import { acceptedAnswers, hungarianOrders, shownHungarian, withArticle } from '@/lib/sentenceAnswers';
import { GROW, wordCount, type ModeLang, type SentencePair } from '@/lib/sentenceGrow';
import { ALL_PAIRS, TALKS, sameMeaning, type Talk } from '@/lib/sentenceTalk';

/** The levels the two modes are written for (a level without sentences shows the ladder). */
export const MODE_LEVELS: readonly PcicLevel[] = PCIC_LEVELS.slice(0, 3);

export interface SentenceSet {
  target: ModeLang;
  source: 'en' | 'es';
  /** Who the learner talks to in the conversation. */
  partner: string;
  grow: Record<string, SentencePair[]>;
  talks: readonly Talk[];
  /** Where the similar sentence after a mistake comes from. */
  pairs: readonly SentencePair[];
  /** Every right way to write `text`, itself first (' / ' between them); `shown` is the translation on screen. */
  accepted: (text: string, shown: string) => string;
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

function spanish(): SentenceSet {
  const orders: Orders = new Map();
  const first = (rows: SentencePair[]) => rows.map(([text, english]): SentencePair => [firstOf(orders, text), english]);
  const grow = Object.fromEntries(Object.entries(growB1 as unknown as Record<string, SentencePair[]>).map(([id, rows]) => [id, first(rows)]));
  const talks = (talksB1 as unknown as Talk[]).map((talk) => ({ ...talk, turns: talk.turns.map((turn) => ({ ...turn, lines: first(turn.lines) })) }));
  const pairs = [...ALL_PAIRS, ...linesOf(grow, talks)];
  return { target: 'es', source: 'en', partner: 'Ana', grow: { ...GROW, ...grow }, talks: [...TALKS, ...talks], pairs, accepted: acceptedIn(pairs, orders) };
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
  const pairs = linesOf(grow, talks);
  // The short example sentences of the word cards are also asked after a mistake.
  const written = new Set(pairs.map(([text]) => text));
  const levels = MODE_LEVELS.map((level) => pcicItemsForLevel(level)).filter((items) => items.some((i) => grow[i.id]));
  for (const item of levels.flat()) {
    const [text, shown] = [exampleIn(item, 'hu')?.trim(), exampleIn(item, source)?.trim()];
    if (!text || !shown || written.has(text) || wordCount(text) < MIN_WORDS || wordCount(text) > MAX_WORDS) continue;
    written.add(text);
    pairs.push([text, shown, item.exampleEn]);
  }
  const accepted = (text: string, shown: string) => [...new Set(acceptedAnswers(sameMeaning(text, shown, pairs)).flatMap((one) => [one, ...[one, ...(orders.get(one) ?? [])].flatMap((form) => withArticle(form, shown)).flatMap(hungarianOrders)]))].join(' / ');
  return { target: 'hu', source, partner: 'Anna', grow, talks, pairs, accepted };
}

let spanishSet: SentenceSet | undefined;
const hungarian = new Map<string, SentenceSet>();

/** The sentences of a pair, or null when none are written for it. The pair's deck is the loaded one (data/pcic.ts). */
export function sentenceSetFor(target: Lang, source: Lang): SentenceSet | null {
  if (target === 'es') return source === 'en' ? (spanishSet ??= spanish()) : null;
  if (target !== 'hu' || (source !== 'en' && source !== 'es')) return null;
  const made = hungarian.get(source) ?? hungarianFrom(source);
  if (getPcicTarget() === 'hu') hungarian.set(source, made);
  return made;
}
