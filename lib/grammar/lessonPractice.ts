// The practice of the Spanish lesson "Preterite or imperfect?" (indefinido-imperfecto): the data of the lesson page and of its
// 8 exercises (data/grammar/practice/es/indefinido-imperfecto.json), and the pure logic around it: drawing a round, queueing a
// wrong item again, the first-try score, the progress of every exercise and of the lesson, the stored rows, and the check of
// typed answers. No React here. `practiceFor` is null for every other lesson, so nothing changes on any other screen.
//
// Stored rows (game_progress `grammar-course`; none of them is read by the existing readers, which look at the states
// 'done' / 'best' / 'run' / 'count' / 'seen' and the key suffixes :best :run :answered :correct :lessontest):
//   `${topic}:practice:${exercise}`        state 'practice'  { v: 1, right: [item id, ...] }   the items answered right at least once
//   `${topic}:practice:${exercise}:round`  state 'round'      { v: 1, ...PracticeRound } | null  the round that was left unfinished
// Cloud sync (lib/cloud/merge.ts) merges only usageMinutes, dailyXp, pcicCards and the streak: gameProgress stays as the
// local device has it, so on a 409 the device that merges keeps its own rows and the other device's answers are lost (the same
// as every other game_progress row today). The `right` list is a set that only grows, so a union merge would be lossless if
// the sync ever gets a rule for these rows; until then nothing in the row shape can prevent the loss.

import { sentenceBuildMatch } from '@/lib/answerMatch';
import type { GrammarGapItem } from '@/lib/games/content';
import { shuffleArray } from '@/lib/shuffle';
import { betterBest, kindBestKey, kindRunKey, kindProgressFromRows } from './lessonScore';
import type { ClozeItem, ContentLang, WhyItem } from './lessonTypes';
import { lessonFor } from './syllabus';
import { isFormAnswerRight } from './typedAnswer';

/** A text of the practice: `en` always, the other languages once they are translated (a lesson Lang4 fits). */
export interface PText {
  en: string;
  es?: string;
  hu?: string;
  de?: string;
}

/** `field[lang] ?? field.en`, as every lesson text is read. */
export const textOf = (t: PText, lang: ContentLang): string => t[lang] ?? t.en;

/** 0 = preterite, 1 = imperfect. */
export type Tense = 0 | 1;

/** The exercises in the order of the lesson page. */
export const EXERCISE_IDS = ['pick', 'choice', 'match', 'why', 'order', 'trans', 'opencloze', 'transform'] as const;
export type ExerciseId = (typeof EXERCISE_IDS)[number];

/** Items per round (fewer when the exercise has fewer). */
export const ROUND_SIZE: Readonly<Record<ExerciseId, number>> = {
  pick: 10,
  choice: 10,
  match: 5,
  why: 10,
  order: 10,
  trans: 10,
  opencloze: 10,
  transform: 5,
};

export const PRACTICE_TOPIC = 'indefinido-imperfecto';
const PRACTICE_LANG = 'es';
/** The right-items row and the unfinished-round row. */
const PRACTICE_STATE = 'practice';
const ROUND_STATE = 'round';

// ---- the data file

export type PickItem =
  | { id: string; rule: PText; tense: Tense; example: string }
  | { id: string; sentence: string; form: string; tr: PText; tense: Tense; why: PText };
export interface ChoiceItem {
  id: string;
  /** The gap is `___`. */
  sentence: string;
  options: string[];
  correct: number;
  why: PText;
  /** The reason per wrong option text (the draft has none for the new items). */
  wrong: Record<string, PText>;
  examples: string[];
  tr: PText;
  /** Marked NEW in the counter. */
  isNew: boolean;
}
export interface MatchItem {
  id: string;
  /** The sentence to find, in the learner's language. */
  tr: PText;
  /** The Spanish sentence with the gap `___`; `options[0]` is the right form, the others differ only in the form. */
  sentence: string;
  options: string[];
  tense: Tense;
  why: PText;
  /** Why `options[i + 1]` is wrong. */
  wrong: PText[];
}
export interface WhyOption {
  text: PText;
  wrong?: PText;
}
export interface WhyPracticeItem {
  id: string;
  sentence: string;
  /** The part of the sentence the question is about. */
  target: string;
  tr: PText;
  options: WhyOption[];
  correct: number;
}
export interface OrderItem {
  id: string;
  tr: PText;
  /** The right word orders (the first is the model). The tiles are the words of the first one plus `extra`. */
  accept: string[][];
  extra: string[];
}
/** Typed, learner's language to Spanish. */
export interface TransToEsItem {
  id: string;
  dir: 'toEs';
  prompt: PText;
  /** The model Spanish sentence, the verb between `*`. */
  model: string;
  accept: string[];
  tense: Tense;
  why: PText;
}
/** Typed, Spanish to the learner's language: one accept list per learner language (`en` is always there). */
export interface TransFromEsItem {
  id: string;
  dir: 'fromEs';
  sentence: string;
  model: PText;
  accept: { en: string[]; hu?: string[]; de?: string[] };
  tense: Tense;
  why: PText;
}
export type TransItem = TransToEsItem | TransFromEsItem;
export interface ClozePracticeItem {
  id: string;
  /** One `___` per gap. */
  text: string;
  /** The accepted words per gap, the first is the model. */
  answers: string[][];
  why: PText;
}
export interface TransformPracticeItem {
  id: string;
  sentence: string;
  /** The tense to rewrite into. */
  tense: Tense;
  tr: PText;
  from: string;
  to: string;
  accept: string[];
}

interface ItemOf {
  pick: PickItem;
  choice: ChoiceItem;
  match: MatchItem;
  why: WhyPracticeItem;
  order: OrderItem;
  trans: TransItem;
  opencloze: ClozePracticeItem;
  transform: TransformPracticeItem;
}
export type PracticeItem = ItemOf[ExerciseId];

export interface PracticeExerciseOf<K extends ExerciseId> {
  id: K;
  title: PText;
  hints?: Record<string, PText>;
  items: ItemOf[K][];
}
export type PracticeExercise = { [K in ExerciseId]: PracticeExerciseOf<K> }[ExerciseId];

export interface PageWord {
  word: string;
  gloss: PText;
  /** The Spanish sentence, the word's form between `*`. */
  example: string;
  tr: PText;
}
export interface PracticePage {
  title: PText;
  tenseNames: [PText, PText];
  sections: { rules: PText; words: PText; change: PText; forms: PText };
  hints: { words: PText; forms: PText };
  rules: { tense: Tense; title: PText; points: PText[] }[];
  example: { parts: { text: string; tense?: Tense }[]; tr: PText };
  words: { tense: Tense; words: PageWord[] }[];
  change: { verb: string; preterite: string; preteriteMeaning: PText; imperfect: string; imperfectMeaning: PText }[];
}

export interface LessonPractice {
  topic: string;
  page: PracticePage;
  exercises: PracticeExercise[];
}

// ---- loading

interface RawFile {
  topic: string;
  page: PracticePage;
  exercises: { id: ExerciseId; title: PText; hints?: Record<string, PText>; items: ({ id: string; own?: true } & Record<string, unknown>)[] }[];
}

const FILE: RawFile = require('@/data/grammar/practice/es/indefinido-imperfecto.json');

const asText = (v: unknown): PText => {
  const t = v as PText | undefined;
  if (!t || typeof t.en !== 'string') throw new Error('practice: a lesson text without en');
  return t;
};

function ownItem(kind: 'choice' | 'why' | 'opencloze', id: string, lessonItems: readonly { id?: string }[]): PracticeItem {
  const raw = lessonItems.find((i) => i.id === id);
  if (!raw) throw new Error(`practice: the lesson has no item ${id}`);
  if (kind === 'choice') {
    const g = raw as GrammarGapItem;
    return {
      id,
      sentence: g.sentence,
      options: g.options,
      correct: g.correct,
      why: asText(g.why),
      wrong: Object.fromEntries(Object.entries(g.wrong).map(([option, t]) => [option, asText(t)])),
      examples: g.examples,
      tr: asText(g.tr),
      isNew: false,
    };
  }
  if (kind === 'why') {
    const w = raw as WhyItem;
    return { id, sentence: w.es, target: w.target ?? '', tr: w.tr, options: w.options, correct: w.correctIndex };
  }
  const c = raw as ClozeItem;
  return { id, text: c.text, answers: c.answers.map((a, i) => [a, ...(c.accept?.[i] ?? [])]), why: c.why };
}

function resolve(): LessonPractice | null {
  const lesson = lessonFor(PRACTICE_LANG, PRACTICE_TOPIC);
  if (!lesson) return null;
  const exercises = FILE.exercises.map((e) => ({
    ...e,
    items: e.items.map((it) =>
      it.own === true && (e.id === 'choice' || e.id === 'why' || e.id === 'opencloze')
        ? ownItem(e.id, it.id, lesson.items as readonly { id?: string }[])
        : it,
    ),
  })) as unknown as PracticeExercise[];
  return { topic: FILE.topic, page: FILE.page, exercises };
}

let cached: LessonPractice | null | undefined;

/** The practice of a lesson: only for the Spanish course lesson `indefinido-imperfecto`, `null` for every other one. */
export function practiceFor(learnedLang: string, topicId: string): LessonPractice | null {
  if (learnedLang !== PRACTICE_LANG || topicId !== PRACTICE_TOPIC) return null;
  if (cached === undefined) cached = resolve();
  return cached;
}

export function exerciseOf<K extends ExerciseId>(p: LessonPractice, id: K): PracticeExerciseOf<K> {
  const e = p.exercises.find((x) => x.id === id);
  if (!e) throw new Error(`practice: no exercise ${id}`);
  return e as unknown as PracticeExerciseOf<K>;
}

/** A seeded order of 0..n-1 (the options of a question are shown in it). */
export function shuffledIndexes(n: number, seed: number): number[] {
  return shuffleArray(Array.from({ length: n }, (_, i) => i), seed);
}

// ---- a round

export interface PracticeMiss {
  prompt: string;
  given: string | null;
  correct: string;
}

/** A round in progress. `ids` is the queue: the drawn items, with a wrong one added again at the end. Plain JSON, it is stored. */
export interface PracticeRound {
  seed: number;
  size: number;
  ids: string[];
  /** Index in `ids` of the item being asked. */
  n: number;
  /** Items answered right (the round ends at `size`). */
  ok: number;
  /** Items missed at least once: they come back marked AGAIN. */
  bad: string[];
  misses: PracticeMiss[];
}

/**
 * A new round: unseen items (not answered right yet) first, random among them, then the seen ones to fill up; the drawn
 * items are shuffled again so a round does not start with all the unseen ones in a fixed order.
 */
export function drawRound(exercise: ExerciseId, itemIds: readonly string[], right: ReadonlySet<string>, seed: number): PracticeRound {
  const size = Math.min(ROUND_SIZE[exercise], itemIds.length);
  const unseen = shuffleArray(
    itemIds.filter((id) => !right.has(id)),
    seed,
  );
  const seen = shuffleArray(
    itemIds.filter((id) => right.has(id)),
    seed + 1,
  );
  const ids = shuffleArray([...unseen, ...seen].slice(0, size), seed + 2);
  return { seed, size, ids, n: 0, ok: 0, bad: [], misses: [] };
}

export const roundFinished = (r: PracticeRound): boolean => r.ok >= r.size;
export const currentId = (r: PracticeRound): string | null => (roundFinished(r) || r.n >= r.ids.length ? null : r.ids[r.n]);

/**
 * The answer to the current item. Right: counted. Wrong: the item is queued again at the end and marked AGAIN, and the
 * first miss is noted in the mistakes list (a second miss of the same item is not noted again).
 */
export function answerRound(r: PracticeRound, correct: boolean, miss?: PracticeMiss): PracticeRound {
  const id = currentId(r);
  if (id === null) return r;
  if (correct) return { ...r, n: r.n + 1, ok: r.ok + 1 };
  const first = !r.bad.includes(id);
  return {
    ...r,
    n: r.n + 1,
    ids: [...r.ids, id],
    bad: first ? [...r.bad, id] : r.bad,
    misses: first && miss ? [...r.misses, miss] : r.misses,
  };
}

/** The round's score: the items right at the first try out of the round's size. */
export const roundScore = (r: PracticeRound): { correct: number; total: number } => ({ correct: r.size - r.bad.length, total: r.size });

// ---- progress (coverage: an item counts once it has been answered right, nothing goes down)

export type PracticeProgress = Record<ExerciseId, ReadonlySet<string>>;

/** Share of the exercise's different items answered right, 0..1 (ids the exercise does not have are ignored). */
export function exerciseShare(items: readonly { id: string }[], right: ReadonlySet<string>): number {
  if (items.length === 0) return 0;
  let n = 0;
  for (const it of items) if (right.has(it.id)) n++;
  return Math.min(1, n / items.length);
}

/** The lesson bar: the average of the shares of the 8 exercises, whole percent (rounded down). */
export function lessonPracticePercent(p: LessonPractice, progress: Partial<Record<ExerciseId, ReadonlySet<string>>>): number {
  const shares = EXERCISE_IDS.map((id) => exerciseShare(exerciseOf(p, id).items, progress[id] ?? new Set()));
  return Math.floor((shares.reduce((a, b) => a + b, 0) / EXERCISE_IDS.length) * 100 + 1e-6);
}

// ---- stored rows

export interface PracticeRow {
  itemId: string;
  state: string;
  data: unknown;
}

export const rightKey = (topicId: string, exercise: ExerciseId): string => `${topicId}:practice:${exercise}`;
export const roundKey = (topicId: string, exercise: ExerciseId): string => `${rightKey(topicId, exercise)}:round`;

const isStrings = (v: unknown): v is string[] => Array.isArray(v) && v.every((x) => typeof x === 'string');
const isInt = (v: unknown, min: number, max: number): v is number => typeof v === 'number' && Number.isInteger(v) && v >= min && v <= max;

/** The row that stores the right items; `rightIds` is merged with what the row had, so it never shrinks. */
export function rightRow(topicId: string, exercise: ExerciseId, before: ReadonlySet<string>, rightIds: readonly string[]): PracticeRow {
  const all = new Set([...before, ...rightIds]);
  return { itemId: rightKey(topicId, exercise), state: PRACTICE_STATE, data: { v: 1, right: [...all].sort() } };
}

/** The right items of an exercise from the stored rows; a missing, broken or old-shaped row gives none, unknown ids are dropped. */
export function rightFromRows(rows: readonly PracticeRow[], topicId: string, exercise: ExerciseId, validIds: ReadonlySet<string>): Set<string> {
  const key = rightKey(topicId, exercise);
  const row = rows.find((r) => r.itemId === key && r.state === PRACTICE_STATE);
  const d = row?.data as { v?: unknown; right?: unknown } | null | undefined;
  if (!d || d.v !== 1 || !isStrings(d.right)) return new Set();
  return new Set(d.right.filter((id) => validIds.has(id)));
}

/** The row that stores the unfinished round (`null` clears it). */
export function roundRow(topicId: string, exercise: ExerciseId, round: PracticeRound | null): PracticeRow {
  return { itemId: roundKey(topicId, exercise), state: ROUND_STATE, data: round === null ? null : { v: 1, ...round } };
}

const isMiss = (m: unknown): m is PracticeMiss => {
  const o = m as PracticeMiss | null;
  return !!o && typeof o.prompt === 'string' && typeof o.correct === 'string' && (o.given === null || typeof o.given === 'string');
};

/** The unfinished round from the stored rows, or null when there is none, it is finished, it is broken or it holds an unknown item. */
export function roundFromRows(rows: readonly PracticeRow[], topicId: string, exercise: ExerciseId, validIds: ReadonlySet<string>): PracticeRound | null {
  const key = roundKey(topicId, exercise);
  const row = rows.find((r) => r.itemId === key && r.state === ROUND_STATE);
  const d = row?.data as (Partial<PracticeRound> & { v?: unknown }) | null | undefined;
  if (!d || d.v !== 1) return null;
  const { seed, size, ids, n, ok, bad, misses } = d;
  if (typeof seed !== 'number' || !Number.isFinite(seed)) return null;
  if (!isInt(size, 1, ROUND_SIZE[exercise]) || !isStrings(ids) || !isStrings(bad) || !Array.isArray(misses) || !misses.every(isMiss)) return null;
  if (!isInt(ok, 0, size - 1) || !isInt(n, 0, ids.length - 1)) return null;
  if (ids.length < size || !ids.every((id) => validIds.has(id)) || !bad.every((id) => ids.includes(id))) return null;
  return { seed, size, ids, n, ok, bad, misses };
}

/** Every exercise's right items from the stored rows. */
export function progressFromRows(rows: readonly PracticeRow[], p: LessonPractice): PracticeProgress {
  const out = {} as Record<ExerciseId, ReadonlySet<string>>;
  for (const id of EXERCISE_IDS) {
    out[id] = rightFromRows(rows, p.topic, id, new Set(exerciseOf(p, id).items.map((i) => i.id)));
  }
  return out;
}

/** The exercise whose old kind the round also scores (the new `pick` and `trans` have no old kind). */
const LEGACY_KIND: Partial<Record<ExerciseId, 'choice' | 'match' | 'why' | 'order' | 'opencloze' | 'transform'>> = {
  choice: 'choice',
  match: 'match',
  why: 'why',
  order: 'order',
  opencloze: 'opencloze',
  transform: 'transform',
};

/**
 * The rows a finished round also writes for the kinds the lesson already had, so the done tick, the course % and the lesson
 * test unlock work as before: the best round of the kind (a weaker one does not lower it) and, from 80%, the done row.
 * The old abandoned `:run` row of the kind is cleared, as the old finish() did (a stale high run would keep the course percent too high).
 */
export function legacyRowsAtRoundEnd(rows: readonly PracticeRow[], topicId: string, exercise: ExerciseId, correct: number, total: number): PracticeRow[] {
  const kind = LEGACY_KIND[exercise];
  if (!kind) return [];
  const prev = kindProgressFromRows([...rows], topicId, kind).best;
  const out: PracticeRow[] = [{ itemId: kindBestKey(topicId, kind), state: 'best', data: betterBest(prev, { correct, total }) }];
  if (total > 0 && Math.round((correct / total) * 100) >= 80) out.push({ itemId: `${topicId}:${kind}`, state: 'done', data: { correct, total } });
  out.push({ itemId: kindRunKey(topicId, kind), state: 'run', data: null });
  return out;
}

// ---- answer checking

/**
 * A typed answer against its accepted list (the first is the model). `typedLang` is the language the learner types in:
 * `es` for Spanish (also any other language without its own rule), `hu` / `de` for the learner's own language. The accent
 * setting decides as everywhere in the lesson drills.
 */
export function isTypedRight(value: string, accept: readonly string[], typedLang: string, strictAccents: boolean): boolean {
  if (accept.length === 0 || value.trim() === '') return false;
  return isFormAnswerRight(value, { answer: accept[0], accept: accept.slice(1) }, typedLang, strictAccents);
}

/** The accepted answers of a `fromEs` item in the learner's language; a language without a list falls back to English. */
export function fromEsAccept(item: TransFromEsItem, learner: string): string[] {
  const list = learner === 'hu' ? item.accept.hu : learner === 'de' ? item.accept.de : undefined;
  return list && list.length > 0 ? list : item.accept.en;
}

/** The typed Translate exercise: Spanish when the learner translates into Spanish, their own language otherwise. */
export function transAnswerRight(item: TransItem, value: string, learner: string, strictAccents: boolean): boolean {
  return item.dir === 'toEs'
    ? isTypedRight(value, item.accept, 'es', strictAccents)
    : isTypedRight(value, fromEsAccept(item, learner), learner, strictAccents);
}

/** The Fill the text exercise: every gap right (a gap may be left out only when it is empty and wrong). */
export function clozeAnswerRight(item: ClozePracticeItem, values: readonly string[], strictAccents: boolean): boolean {
  return item.answers.length > 0 && item.answers.every((a, i) => isTypedRight(values[i] ?? '', a, 'es', strictAccents));
}

/** The Sentence rewrite exercise. */
export function transformAnswerRight(item: TransformPracticeItem, value: string, strictAccents: boolean): boolean {
  return isTypedRight(value, item.accept, 'es', strictAccents);
}

/** The Word order exercise: the placed tiles, in order, equal one of the right orders. */
export function orderAnswerRight(item: OrderItem, placed: readonly string[]): boolean {
  return item.accept.some((a) => sentenceBuildMatch([...placed], a));
}

/**
 * The id an answer's XP is paid under (lib/xpAward.ts keys by item id only). The items the lesson already had keep their own
 * ids, so XP earned for them elsewhere is shared; the exercise's own items (pick-1, match-1, trans-1 ...) get the lesson's name
 * in front, so another lesson on the same engine cannot collide with them.
 */
export function xpItemId(topicId: string, exercise: ExerciseId, id: string): string {
  const own = FILE.exercises.find((e) => e.id === exercise)?.items.find((i) => i.id === id)?.own === true;
  return own ? id : `${topicId}:${id}`;
}
