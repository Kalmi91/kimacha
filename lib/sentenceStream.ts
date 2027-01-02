// The running sentences (Sentences tab, Kálmán 2026-12-30): no rounds, no levels, one sentence after the other for as long as the learner
// likes. It starts with words that are well known, so that it goes well; after about four such sentences in a row without a mistake
// (the learner's own answers decide, lib/practice/difficulty.ts, Kálmán 2027-01-02) comes one hard sentence, a word to repeat or a new one in turn: what went wrong, what is due today, and when that is done what is due tomorrow. Only when nothing of these
// is left does a new word come (Kálmán 2026-12-31: older words first, work ahead for tomorrow). A mistake goes back to the easy ones.
// Most of the easy sentences also practise a pair of forms that are easily mixed up (lib/sentenceGrammar.ts). How long the
// sentences are follows lib/sentenceAdapt.ts. The other easy sentence is a line of the conversation that comes next, so that the
// conversation goes better after the sentences (Kálmán 2026-12-30). After a mistake similar sentences come until they go well, one for
// each word that went wrong, and the sentence itself is asked again 4, then 8, then 16 sentences later (Kálmán 2027-01-02). Everything here is pure; the screen is components/sentences/SentenceModes.tsx.

import type { PcicItem, PcicLevel } from '@/data/pcic';
import { asDeLevel } from '@/lib/deForms';
import { isLearnedCard, isSentenceKnownIn, sentenceTokens, unknownTokensIn } from '@/lib/knownSentence';
import { TOPICS, findTopic, type GrammarTopic } from '@/lib/sentenceGrammar';
import { isPair, nextWords, SOON_WORDS, vocabularyOf, wordCount, type Direction, type ModeLang, type SentencePair, type Vocabulary } from '@/lib/sentenceGrow';
import { FIRSTS_WINDOW, easyBeforeHard } from '@/lib/practice/difficulty';
import { HALVES_PER_STEP } from '@/lib/practice/halfStep';
import { firstForm, wordIn } from '@/lib/pcicItemText';
import { KNOWN_INTERVAL_DAYS, addDays, sm2NewCard, type Sm2Card } from '@/lib/sm2';

/** Of three easy sentences two practise grammar; the third is any sentence. */
const isGrammarTurn = (easyRun: number): boolean => easyRun % 3 < 2;
/** A pair of forms is practised for so many sentences before the next pair. */
const TOPIC_RUN = 4;
const TOPIC_MIN = 3;
/** A word sits well when its card has come this far. */
export const EASY_DAYS = 8;
/** A word met here is asked so many times more before it counts as known, and with so many of them open no other new word comes. */
export const MET_TIMES = 2;
export const MET_MAX = 3;
/** How many sentences and words are held back from coming again. */
const RECENT_SENTENCES = 80;
const RECENT_WORDS = 4;
/** After so many other sentences the one that went wrong is asked again. It comes more than once (Kálmán 2027-01-02, "többször is feljöhetne"):
 *  while it goes well, ever later, and after another mistake from the start. */
export const BACK_AFTER = 4;
export const BACK_GAPS = [BACK_AFTER, 8, 16] as const;
const BACK_MAX = 12;
/** So many sentences at most are spent on one mistake: then it goes on, and the sentence still comes back. */
export const PRACTICE_MAX = 6;
/** How many missed words are kept. */
export const MAX_MISSED = 10;
/** Longer words are hard to spell, and this is not a spelling exercise: they come only when nothing else is left. */
const EASY_LETTERS: Record<ModeLang, number> = { es: 9, en: 9, hu: 11, de: 11 };
/** So many fitting sentences are enough to choose from. */
const ENOUGH = 12;
/** Of the sentences of a topic, so many are looked at: with few words known most of them cannot be read yet. */
const MAX_LOOKS = 60;

export type Kind = 'easy' | 'fresh' | 'new';

export interface Task {
  pair: SentencePair;
  dir: Direction;
  kind: Kind;
  /** The fresh or the new word. */
  wordId?: string;
  topic?: string;
  side?: string;
  /** A line of the conversation that comes next. */
  talk?: boolean;
  /** It went wrong a few sentences ago: does it go now? */
  again?: boolean;
  /** The how manieth time that is, from 0. */
  round?: number;
}

/** A sentence that went wrong, and how many others still come before it. */
interface Back { pair: SentencePair; dir: Direction; left: number; round?: number; topic?: string; side?: string }

export interface Stream {
  v: 1;
  day: string;
  task: Task | null;
  /** Answers given since the sentence on screen went wrong (0 = not answered yet), the similar sentence asked now, and the words
   *  that still have to go well. */
  tries: number;
  alt: SentencePair | null;
  drill: string[];
  back: Back[];
  /** Easy sentences in a row without a mistake. */
  easyRun: number;
  /** Whether the last sentences were right at the first try (the newest last): how many easy ones come before a hard one follows them. */
  firsts: boolean[];
  /** The last hard sentence: a word to repeat and a new word take turns. */
  lastHard: 'fresh' | 'new' | null;
  /** Every right answer in a row, and the right ones of the day. */
  run: number;
  right: number;
  /** Words that went wrong: they come first among the fresh ones. */
  missed: string[];
  /** New words met here, with how often they are still to be asked; `done` = asked often enough. */
  met: Record<string, number>;
  done: string[];
  /** How often each word was repeated today: two right answers move a word on (lib/practice/halfStep.ts), then its turn is over. */
  repeated: Record<string, number>;
  recent: string[];
  /** What those sentences mean: two sentences with one translation (No estoy bien. / Yo no estoy bien.) look like the same task. */
  recentMeanings: string[];
  recentWords: string[];
  topic: string | null;
  topicLeft: number;
  /** The side of the last grammar sentence. */
  side: string | null;
  /** The topics in the order they were practised, the last one at the end, and how much each still goes wrong. */
  topics: string[];
  weak: Record<string, number>;
  /** The direction of the last sentence that practised no grammar. */
  dir: Direction;
}

export const startStream = (day: string): Stream => ({
  v: 1, day, task: null, tries: 0, alt: null, drill: [], back: [], easyRun: 0, firsts: [], lastHard: null, run: 0, right: 0, missed: [], met: {}, done: [], repeated: {}, recent: [], recentMeanings: [], recentWords: [],
  topic: null, topicLeft: 0, side: null, topics: [], weak: {}, dir: 'es-en',
});

export interface StreamDeps {
  lang: ModeLang;
  /** The learner's level: grammar above it is not practised. */
  level: PcicLevel;
  /** The learner's cards (with the ones of `cardsWithMet`). */
  cards: readonly Sm2Card[];
  /** The words of the level, in the Words tab's order: the new ones come from here. */
  items: readonly PcicItem[];
  /** The words that sit well, and all of them. */
  easy: Vocabulary;
  vocab: Vocabulary;
  srsDay: string;
  len: number;
  steps: (id: string) => readonly SentencePair[];
  grammar: (topic: GrammarTopic) => Record<string, SentencePair[]>;
  /** The lines of the conversation that comes next. */
  talk?: readonly SentencePair[];
  random: () => number;
}

export const isEasyCard = (card: Sm2Card): boolean => isLearnedCard(card) && card.state === 'review' && (card.known === true || card.interval >= EASY_DAYS);
const isDue = (card: Sm2Card, day: string): boolean => card.state !== 'new' && card.due !== '' && card.due <= day;
/** Due tomorrow, and not seen today: a word that was learned today is not hurried on. */
const isDueNext = (card: Sm2Card, tomorrow: string, today: string): boolean => card.lastReview !== today && isDue(card, tomorrow);
const isFreshCard = (card: Sm2Card, day: string): boolean => card.state !== 'new' && !card.known && (card.state === 'learning' || card.interval < EASY_DAYS || card.due <= day);

const asLearned = (id: string, interval: number): Sm2Card => ({ ...sm2NewCard(id), state: 'review', reps: 1, interval, due: '9999-12-31', known: interval >= EASY_DAYS });
/** Asked before, or learned on a beginner card ("I learned it": still 'new', with the day it was introduced on). */
const isSeen = (card: Sm2Card): boolean => card.state !== 'new' || !!card.introducedAt;
const started = (cards: readonly Sm2Card[]): Set<string> => new Set(cards.filter(isSeen).map((c) => c.itemId));

/** The cards as the sentences see them: every word that was seen can be read, and the words that were met here and have no card yet
 *  are fresh until they were asked often enough. */
export function cardsWithMet(cards: readonly Sm2Card[], { met, done }: Pick<Stream, 'met' | 'done'>): Sm2Card[] {
  const own = started(cards);
  // A word that was only met or answered wrong so far counts too: it is one to repeat, and a beginner has no others.
  const seen = cards.map((c) => (isSeen(c) && !isLearnedCard(c) ? { ...c, state: 'review' as const, interval: Math.max(1, c.interval) } : c));
  return [...seen, ...Object.keys(met).filter((id) => !own.has(id)).map((id) => asLearned(id, 1)), ...done.filter((id) => !own.has(id) && !(id in met)).map((id) => asLearned(id, KNOWN_INTERVAL_DAYS))];
}

/** Whether the cards have enough well-known words to go on with; if not, `below` (the words of the levels below) count as known. */
export function cardsWithBelow(cards: readonly Sm2Card[], below: readonly PcicItem[], enough: (cards: readonly Sm2Card[]) => boolean): readonly Sm2Card[] {
  if (below.length === 0 || enough(cards)) return cards;
  const own = started(cards);
  return [...cards, ...below.filter((i) => !own.has(i.id)).map((i) => asLearned(i.id, KNOWN_INTERVAL_DAYS))];
}

function shuffled<T>(list: readonly T[], random: () => number): T[] {
  const out = [...list];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

// "como" (like) and "una" (a) need no card, but in "Como mucho." and "Es la una." they are the verb comer and the hour.
const OTHER_WORD: readonly { said: RegExp; needs: string }[] = [
  { said: /(?<!(?:soy|es|canta|duerme|pronto|tan \p{L}+) )(?<!\p{L})como(?! (?:tú|yo|él|ella|siempre)(?!\p{L}))(?!\p{L})/u, needs: 'comes' },
  { said: /(?<!\p{L})la una(?!\p{L}| \p{L})/u, needs: 'uno' },
];
const meansKnown = (lang: ModeLang, text: string, words: ReadonlySet<string>): boolean =>
  lang !== 'es' || OTHER_WORD.every(({ said, needs }) => words.has(needs) || !said.test(text.toLowerCase()));

// Whether a sentence can be read is asked again and again for the same words (Hungarian endings make it slow): kept for each vocabulary.
const asked = new WeakMap<ReadonlySet<string>, Map<string, boolean>>();
function readable({ lang, level }: StreamDeps, text: string, words: ReadonlySet<string>): boolean {
  let answers = asked.get(words);
  if (!answers) asked.set(words, (answers = new Map()));
  let answer = answers.get(text);
  if (answer === undefined) answers.set(text, (answer = meansKnown(lang, text, words) && isSentenceKnownIn(text, lang, words, asDeLevel(level) ?? 'A1')));
  return answer;
}

/** Whether all of a sentence can be read but one word, one of the next words of the level (its meaning stands with it). */
function almostReadable(deps: StreamDeps, text: string): boolean {
  return readable(deps, text, deps.vocab.wider) && meansKnown(deps.lang, text, deps.vocab.known) && new Set(unknownTokensIn(text, deps.lang, deps.vocab.known)).size <= 1;
}

/** The words that are known with no card at all (yo, no, como): a sentence of these alone ("Yo no.") builds nothing. */
const bare = new Map<ModeLang, ReadonlySet<string>>();
function bareWords(lang: ModeLang): ReadonlySet<string> {
  let words = bare.get(lang);
  if (!words) bare.set(lang, (words = vocabularyOf([], [], () => undefined, new Set(), lang).known));
  return words;
}
const isScrap = (deps: StreamDeps, text: string): boolean => wordCount(text) < 3 && readable(deps, text, bareWords(deps.lang));

/** Small words with more than one meaning: the one on the card may be the wrong one here. */
const TWO_MEANINGS: Partial<Record<ModeLang, ReadonlySet<string>>> = { hu: new Set(['az', 'ki', 'alatt']), de: new Set(['sein', 'sie', 'ihr', 'das', 'zu', 'laut']), en: new Set(['may', 'her']) };

/** The small words of a sentence (él, nem, with) that count as known without a card, but that the learner has neither had on a card nor
 *  in an earlier sentence: their meaning is told once. `items`: the words of A1. */
export function firstSmallWords(sentence: string, { lang, cards, items, recent }: { lang: ModeLang; cards: readonly Sm2Card[]; items: readonly PcicItem[]; recent: readonly string[] }): string[] {
  const own = started(cards);
  const earlier = new Set(recent.filter((text) => text !== sentence).flatMap((text) => sentenceTokens(text, lang)));
  const out: string[] = [];
  for (const token of new Set(sentenceTokens(sentence, lang))) {
    if (!bareWords(lang).has(token) || earlier.has(token) || TWO_MEANINGS[lang]?.has(token)) continue;
    const same = items.filter((item) => firstForm(wordIn(item, lang) ?? '', lang).toLowerCase() === token);
    if (same.length > 0 && !same.some((item) => own.has(item.id))) out.push(same[0].id);
  }
  return out;
}

/** The last `count` sentences and their translations: none of them comes now, nor another sentence with the same translation. */
const held = (state: Stream, count = RECENT_SENTENCES): Set<string> => new Set([...state.recent.slice(-count), ...state.recentMeanings.slice(-count)]);
const isHeld = (recent: ReadonlySet<string>, [text, meaning]: SentencePair): boolean => recent.has(text) || recent.has(meaning);
const added = (list: readonly string[], one: string): string[] => [...list.filter((t) => t !== one), one].slice(-RECENT_SENTENCES);

/** The best sentence to ask: easy to spell, not longer than the learner's length, and close to it. */
function best(deps: StreamDeps, pairs: readonly SentencePair[]): SentencePair | undefined {
  const cost = ([text]: SentencePair) => {
    const longer = wordCount(text) - deps.len;
    const spelling = sentenceTokens(text, deps.lang).some((w) => w.length > EASY_LETTERS[deps.lang]) ? 3 : 0;
    return spelling + (isScrap(deps, text) ? 6 : 0) + (longer > 0 ? longer * 4 : -longer);
  };
  return pairs.map((pair) => ({ pair, at: cost(pair) })).sort((a, b) => a.at - b.at)[0]?.pair;
}

/** Up to `count` sentences of these words that the learner can read and has not just had. */
function sentencesFor(deps: StreamDeps, ids: readonly string[], words: ReadonlySet<string> | 'almost', recent: ReadonlySet<string>, count = ENOUGH): SentencePair[] {
  const fits = (text: string) => (words === 'almost' ? almostReadable(deps, text) : readable(deps, text, words));
  const out: SentencePair[] = [];
  for (const id of ids) {
    for (const pair of deps.steps(id)) if (!isHeld(recent, pair) && fits(pair[0])) out.push(pair);
    if (out.length >= count) break;
  }
  return out;
}

const LEVELS: readonly PcicLevel[] = ['A1', 'A2', 'B1', 'B2', 'C1'];

const topicsAt = (deps: StreamDeps): GrammarTopic[] => TOPICS[deps.lang].filter((topic) => LEVELS.indexOf(topic.level) <= LEVELS.indexOf(deps.level));

/** Whether the learner's words are enough to run on: easy sentences, and both sides of a few topics. */
export function hasEnough(deps: StreamDeps): boolean {
  if (sentencesFor(deps, deps.cards.filter(isEasyCard).map((c) => c.itemId), deps.easy.known, new Set()).length < ENOUGH) return false;
  const topics = topicsAt(deps);
  let missing = Math.min(TOPIC_MIN, topics.length);
  for (const topic of topics) {
    if (missing === 0) break;
    if (Object.values(deps.grammar(topic)).every((pairs) => pairs.slice(0, MAX_LOOKS).some(([text]) => readable(deps, text, deps.vocab.known)))) missing--;
  }
  return missing === 0;
}

function grammarTask(deps: StreamDeps, state: Stream, recent: ReadonlySet<string>): { task: Task; topic: string; left: number } | null {
  const met = deps.level === 'A1' ? new Set(deps.cards.filter(isLearnedCard).map((c) => c.itemId)) : null;
  const own = topicsAt(deps).filter((topic) => !met || !topic.needs || topic.needs.every((id) => met.has(id)));
  // the one that goes wrong most, then the one that was practised longest ago
  const order = [...own].sort((a, b) => (state.weak[b.id] ?? 0) - (state.weak[a.id] ?? 0) || state.topics.lastIndexOf(a.id) - state.topics.lastIndexOf(b.id));
  const running = state.topicLeft > 0 ? own.find((topic) => topic.id === state.topic) : undefined;
  const rest = order.filter((topic) => topic.id !== state.topic);
  for (const topic of running ? [running, ...rest] : rest.length > 0 ? rest : order) {
    const sides = Object.entries(deps.grammar(topic)).flatMap(([side, pairs]) => {
      const fit: SentencePair[] = [];
      for (const pair of shuffled(pairs, deps.random).slice(0, MAX_LOOKS)) {
        if (isHeld(recent, pair) || !readable(deps, pair[0], deps.vocab.known)) continue;
        fit.push(pair);
        if (fit.length >= ENOUGH) break;
      }
      const pair = best(deps, fit);
      return pair ? [{ side, pair }] : [];
    });
    // one side alone is no choice
    if (sides.length < 2) continue;
    // mostly the other side than last time, but not always: turns would give the answer away
    const others = sides.filter(({ side }) => side !== state.side);
    const from = deps.random() < 0.65 && others.length > 0 ? others : sides;
    const { side, pair } = from[Math.floor(deps.random() * from.length)];
    return { task: { pair, dir: 'en-es', kind: 'easy', topic: topic.id, side }, topic: topic.id, left: topic === running ? state.topicLeft - 1 : TOPIC_RUN - 1 };
  }
  return null;
}

/** The fresh words, the ones that need it most first. */
function freshWords(deps: StreamDeps, state: Stream): string[] {
  const held = new Set(state.recentWords);
  const times = (c: Sm2Card) => state.repeated[c.itemId] ?? 0;
  const tomorrow = addDays(deps.srsDay, 1);
  // 0 = due today, 1 = due tomorrow, 2 = the others that do not sit well yet, and what had its turns today
  const turns = new Map(deps.cards.map((c) => [c, times(c) >= HALVES_PER_STEP ? 2 : isDue(c, deps.srsDay) ? 0 : isDueNext(c, tomorrow, state.day) ? 1 : 2]));
  const cards = deps.cards
    .filter((c) => isFreshCard(c, deps.srsDay) || turns.get(c)! < 2)
    .sort((a, b) => turns.get(a)! - turns.get(b)! || times(a) - times(b) || Number(b.state === 'learning') - Number(a.state === 'learning') || a.interval - b.interval || (a.lastReview ?? '').localeCompare(b.lastReview ?? ''))
    .map((c) => c.itemId);
  const all = [...new Set([...state.missed, ...Object.keys(state.met), ...cards])];
  return [...all.filter((id) => !held.has(id)), ...all.filter((id) => held.has(id))];
}

/** The words that come before any new one: those that went wrong, and those due today or tomorrow that had no turn today. */
function toRepeat(deps: StreamDeps, state: Stream): Set<string> {
  const tomorrow = addDays(deps.srsDay, 1);
  const open = deps.cards.filter((c) => (state.repeated[c.itemId] ?? 0) < HALVES_PER_STEP && (isDue(c, deps.srsDay) || isDueNext(c, tomorrow, state.day)));
  const ids = new Set([...state.missed, ...open.map((c) => c.itemId)]);
  // the word that was just asked does not come twice in a row
  ids.delete(state.recentWords[state.recentWords.length - 1]);
  return ids;
}

/** The next sentence of a kind, or null when there is none. In place of a new word comes one to repeat, as long as there is one (`sure`: no). */
function taskOf(kind: Kind, deps: StreamDeps, state: Stream, recent: ReadonlySet<string>, sure = false): Task | null {
  if (kind === 'easy') {
    const dir: Direction = state.dir === 'en-es' ? 'es-en' : 'en-es';
    const line = best(deps, shuffled((deps.talk ?? []).filter((pair) => !isHeld(recent, pair) && readable(deps, pair[0], deps.vocab.known)), deps.random));
    if (line) return { pair: line, dir, kind, talk: true };
    const [well, all] = [deps.cards.filter(isEasyCard), deps.cards.filter(isLearnedCard)].map((cards) => shuffled(cards.map((c) => c.itemId), deps.random));
    const pair = best(deps, sentencesFor(deps, well, deps.easy.known, recent)) ?? best(deps, sentencesFor(deps, all, deps.vocab.known, recent)) ?? best(deps, sentencesFor(deps, all, 'almost', recent));
    return pair ? { pair, dir, kind } : null;
  }
  if (kind === 'new' && !sure) {
    const open = toRepeat(deps, state);
    for (const id of freshWords(deps, state).filter((one) => open.has(one))) {
      const pair = best(deps, sentencesFor(deps, [id], deps.vocab.known, recent));
      if (pair && !isScrap(deps, pair[0])) return { pair, dir: 'en-es', kind: 'fresh', wordId: id };
    }
  }
  if (kind === 'fresh') {
    // a beginner's words make few sentences alone: then one of the next words may help
    for (const words of [deps.vocab.known, 'almost'] as const) {
      for (const id of freshWords(deps, state)) {
        const pair = best(deps, sentencesFor(deps, [id], words, recent));
        if (pair && !isScrap(deps, pair[0])) return { pair, dir: 'en-es', kind, wordId: id };
      }
    }
    return null;
  }
  // of the next words, the ones the conversation needs come first
  const said = new Set((deps.talk ?? []).flatMap(([text]) => sentenceTokens(text, deps.lang)));
  const needed = new Set(deps.vocab.soon.filter(({ tokens }) => [...said].some((w) => tokens.has(w) && !deps.vocab.known.has(w))).map(({ id }) => id));
  const upcoming = nextWords(deps.items, deps.cards).slice(0, SOON_WORDS).sort((a, b) => Number(needed.has(b.id)) - Number(needed.has(a.id)));
  // only this word is new in its sentence; for a beginner another one of the next words may be in it too
  for (const wide of [false, true]) {
    let hard: Task | null = null;
    for (const { id } of upcoming) {
      const own = deps.vocab.soon.find((w) => w.id === id)?.tokens;
      if (!own) continue;
      const pair = best(deps, sentencesFor(deps, [id], wide ? deps.vocab.wider : new Set([...deps.vocab.known, ...own]), recent));
      if (!pair) continue;
      const task: Task = { pair, dir: 'es-en', kind, wordId: id };
      if (!isScrap(deps, pair[0]) && sentenceTokens(pair[0], deps.lang).every((w) => w.length <= EASY_LETTERS[deps.lang])) return task;
      hard ??= task;
    }
    if (hard) return hard;
  }
  return null;
}

/** What comes after the sentences so far. */
export const nextKind = (state: Stream): Kind => {
  if (state.easyRun < easyBeforeHard(state.firsts)) return 'easy';
  return state.lastHard === 'fresh' && Object.keys(state.met).length < MET_MAX ? 'new' : 'fresh';
};

/** The state with the next sentence in it; `task` is null when the learner has nothing to build from yet. */
export function withNextTask(state: Stream, deps: StreamDeps): Stream {
  const wish = nextKind(state);
  const clean: Stream = { ...state, tries: 0, alt: null, drill: [] };
  const due = state.back.find((one) => one.left <= 0);
  if (due) return remember({ ...clean, back: state.back.filter((one) => one !== due) }, { pair: due.pair, dir: due.dir, kind: 'easy', topic: due.topic, side: due.side, again: true, round: due.round ?? 0 });
  const order: Record<Kind, Kind[]> = { easy: ['easy', 'fresh', 'new'], fresh: ['fresh', 'new', 'easy'], new: ['new', 'easy', 'fresh'] };
  const room = Object.keys(state.met).length < MET_MAX;
  // the second time around the sentences may come again
  for (const recent of [held(state), held(state, 3), held(state, 1)]) {
    if (wish === 'easy' && isGrammarTurn(state.easyRun)) {
      const grammar = grammarTask(deps, state, recent);
      if (grammar) return remember({ ...clean, topic: grammar.topic, topicLeft: grammar.left, side: grammar.task.side ?? null, topics: [...state.topics.filter((t) => t !== grammar.topic), grammar.topic] }, grammar.task);
    }
    for (const kind of order[wish]) {
      if (kind === 'new' && !room) continue;
      const task = taskOf(kind, deps, state, recent);
      if (task) return remember(kind === 'easy' ? { ...clean, dir: task.dir } : clean, task);
    }
  }
  const task = taskOf('new', deps, state, held(state, 1), true) ?? taskOf('new', deps, state, new Set(), true);
  return task ? remember(clean, task) : { ...clean, task: null };
}

function remember(state: Stream, task: Task): Stream {
  return {
    ...state,
    task,
    recent: added(state.recent, task.pair[0]),
    recentMeanings: added(state.recentMeanings, task.pair[1]),
    recentWords: task.wordId ? [...state.recentWords.filter((id) => id !== task.wordId), task.wordId].slice(-RECENT_WORDS) : state.recentWords,
  };
}

export interface Answer {
  right: boolean;
  /** Words of the sentence that went wrong, and the forms that were mixed up. */
  wrongIds?: readonly string[];
  mixed?: string;
  /** Another sentence to practise what went wrong, and the words that still have to go well (with the ones in it). */
  similar?: SentencePair | null;
  words?: readonly string[];
}

const withBack = (back: readonly Back[], { pair, dir, topic, side }: Task, round = 0): Back[] => [...back.filter((one) => one.pair[0] !== pair[0]), { pair, dir, left: BACK_GAPS[round], round, topic, side }].slice(-BACK_MAX);

/** The sentence on screen was answered. `next`: the sentence is done, `withNextTask` brings the one after it. */
export function answerStream(state: Stream, { right, wrongIds = [], mixed, similar = null, words = [] }: Answer): { state: Stream; next: boolean } {
  const { task } = state;
  if (!task) return { state, next: true };
  const first = state.tries === 0;
  const weak = { ...state.weak };
  if (mixed) weak[mixed] = Math.min(6, (weak[mixed] ?? 0) + 3);
  else if (right && first && task.topic && weak[task.topic]) weak[task.topic] -= 1;
  const firsts = first ? [...state.firsts, right].slice(-FIRSTS_WINDOW) : state.firsts;
  const lastHard = task.kind === 'easy' ? state.lastHard : task.kind;
  const counted: Stream = { ...state, firsts, lastHard, weak, right: state.right + (right ? 1 : 0), run: right ? state.run + 1 : 0 };
  const id = task.wordId;
  const other = similar && state.tries < PRACTICE_MAX - 1 ? { alt: similar, drill: [...words], recent: added(state.recent, similar[0]), recentMeanings: added(state.recentMeanings, similar[1]) } : null;
  // the sentence is done: the ones that wait to be asked again come one nearer, the one that just went wrong does not
  const finished = (after: Stream): { state: Stream; next: boolean } => ({ state: { ...after, back: after.back.map((one) => (one.pair[0] === task.pair[0] ? one : { ...one, left: one.left - 1 })) }, next: true });
  if (!right) {
    const missed = [...new Set([...state.missed, ...(id && task.kind === 'fresh' ? [id] : []), ...wrongIds])].slice(-MAX_MISSED);
    // the same forms stay for a while
    const stay = mixed && mixed === state.topic ? { topicLeft: Math.max(2, state.topicLeft) } : {};
    const met = task.kind === 'new' && id ? { ...state.met, [id]: MET_TIMES } : state.met;
    const after: Stream = { ...counted, ...stay, missed, met, easyRun: 0 };
    if (other) return { state: { ...after, ...other, back: first ? withBack(after.back, task) : after.back, tries: state.tries + 1 }, next: false };
    return first ? { state: { ...after, back: withBack(after.back, task), tries: 1, alt: null }, next: false } : finished(after);
  }
  if (!first) return other ? { state: { ...counted, ...other, easyRun: 0, tries: state.tries + 1 }, next: false } : finished({ ...counted, easyRun: 0 });
  // a sentence that is asked again after a mistake is the hard one of its run
  if (task.again) {
    const round = (task.round ?? 0) + 1;
    return finished({ ...counted, back: round < BACK_GAPS.length ? withBack(counted.back, task, round) : counted.back, easyRun: 0 });
  }
  if (task.kind === 'easy') return finished({ ...counted, easyRun: state.easyRun >= easyBeforeHard(state.firsts) ? 1 : state.easyRun + 1 });
  const repeated = task.kind === 'fresh' && id ? { ...state.repeated, [id]: (state.repeated[id] ?? 0) + 1 } : state.repeated;
  const met = { ...state.met };
  let done = state.done;
  if (task.kind === 'new' && id) met[id] = MET_TIMES;
  else if (id && id in met) {
    met[id] -= 1;
    if (met[id] <= 0) {
      delete met[id];
      done = [...done, id];
    }
  }
  // one hard sentence at a time: after it the easy ones again
  return finished({ ...counted, met, done, repeated, missed: state.missed.filter((m) => m !== id), easyRun: 0 });
}

/** After a mistake in the forms: another sentence on the same side of the same topic. */
export function similarGrammar(deps: StreamDeps, state: Stream, topic: GrammarTopic, side: string | undefined): SentencePair | null {
  const recent = held(state);
  const fit = shuffled((side && deps.grammar(topic)[side]) || [], deps.random).filter((pair) => !isHeld(recent, pair) && readable(deps, pair[0], deps.vocab.known));
  return best(deps, fit.slice(0, ENOUGH)) ?? null;
}

const isStrings = (x: unknown): x is string[] => Array.isArray(x) && x.every((one) => typeof one === 'string');
const isCounts = (x: unknown): x is Record<string, number> => typeof x === 'object' && x !== null && !Array.isArray(x) && Object.values(x).every((n) => typeof n === 'number');

const isFlags = (x: unknown): boolean => Array.isArray(x) && x.every((one) => typeof one === 'boolean');

/** The saved state, or a fresh one; on another day the counters of the day start again. */
export function parseStream(raw: unknown, day: string, lang: ModeLang): Stream {
  const s = raw as Partial<Stream> | null;
  if (typeof s !== 'object' || s === null || s.v !== 1) return startStream(day);
  if (![s.missed, s.done, s.recent, s.recentMeanings ?? [], s.recentWords, s.topics].every(isStrings) || !isCounts(s.met) || !isCounts(s.weak) || !isCounts(s.repeated ?? {}) || !isFlags(s.firsts ?? [])) return startStream(day);
  const back = (Array.isArray(s.back) ? s.back : []).filter((one) => isPair(one?.pair) && (one.dir === 'en-es' || one.dir === 'es-en') && typeof one.left === 'number');
  const state = { ...startStream(day), ...s, back, drill: isStrings(s.drill) ? s.drill : [] } as Stream;
  const { task, alt } = state;
  const fits = task === null || (isPair(task.pair) && (task.dir === 'en-es' || task.dir === 'es-en') && ['easy', 'fresh', 'new'].includes(task.kind) && (task.topic === undefined || !!findTopic(lang, task.topic)));
  const kept: Stream = fits && (alt === null || isPair(alt)) ? state : { ...state, task: null, tries: 0, alt: null, drill: [] };
  return s.day === day ? kept : { ...kept, day, right: 0, repeated: {} };
}
