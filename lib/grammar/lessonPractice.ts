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
import type { GrammarGapItem, GrammarKind } from '@/lib/games/content';
import { shuffleArray } from '@/lib/shuffle';
import { isA2Topic, resolveA2, type A2Cell, type A2Lesson } from './a2Practice';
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

/** A table round (`table1` ...) of the A2 lessons, and their lesson test: rounds that are not one of the exercises. */
export type RoundKind = ExerciseId | `table${number}` | 'test';
export const TABLE_ROUND_SIZE = 10;
export const TEST_ROUND_SIZE = 10;
export const isTableKind = (k: string): k is `table${number}` => /^table\d+$/.test(k);
/** Every cell of the table is done (typed right without help): the next round starts the table over. */
export const tablePassDone = (k: RoundKind, itemIds: readonly string[], right: ReadonlySet<string>): boolean =>
  isTableKind(k) && itemIds.length > 0 && itemIds.every((id) => right.has(id));
const roundSizeOf = (k: RoundKind): number => (isTableKind(k) ? TABLE_ROUND_SIZE : k === 'test' ? TEST_ROUND_SIZE : ROUND_SIZE[k]);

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
  /** The A2 lessons only (lib/grammar/a2Practice.ts): the lesson page data, and the old kinds their rounds also score. */
  a2?: A2Lesson;
  legacyKinds?: GrammarKind[];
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
const a2Cached = new Map<string, LessonPractice | null>();

/** The practice of a lesson: the Spanish course lesson `indefinido-imperfecto` and the 24 A2 lessons (a2Practice.ts), `null` for every other one. */
export function practiceFor(learnedLang: string, topicId: string): LessonPractice | null {
  if (learnedLang !== PRACTICE_LANG) return null;
  if (topicId !== PRACTICE_TOPIC) {
    if (!isA2Topic(topicId)) return null;
    // a file is read when its lesson is opened for the first time
    if (!a2Cached.has(topicId)) a2Cached.set(topicId, resolveA2(topicId));
    return a2Cached.get(topicId) ?? null;
  }
  if (cached === undefined) cached = resolve();
  return cached;
}

export function exerciseOf<K extends ExerciseId>(p: LessonPractice, id: K): PracticeExerciseOf<K> {
  const e = p.exercises.find((x) => x.id === id);
  if (!e) throw new Error(`practice: no exercise ${id}`);
  return e as unknown as PracticeExerciseOf<K>;
}

export type RoundView = ExerciseId | 'cell';
export interface RoundEntry {
  view: RoundView;
  item: PracticeItem | A2Cell;
}

/** What a round draws from: the items of one exercise, the cells of one table, or (the A2 lesson test) the items of every exercise. */
export function roundEntries(p: LessonPractice, kind: RoundKind): Map<string, RoundEntry> {
  const out = new Map<string, RoundEntry>();
  if (isTableKind(kind)) {
    for (const c of p.a2?.tables.find((t) => t.id === kind)?.cells ?? []) out.set(c.id, { view: 'cell', item: c });
    return out;
  }
  for (const e of p.exercises) {
    if (kind !== 'test' && e.id !== kind) continue;
    for (const item of e.items) out.set(item.id, { view: e.id, item: item as PracticeItem });
  }
  return out;
}

/** The exercises of a lesson in the order of its page. */
export const exerciseIdsOf = (p: LessonPractice): ExerciseId[] => p.exercises.map((e) => e.id);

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

/** A round in progress. `ids` is the queue: the drawn items, each asked once (a wrong one is not asked again). Plain JSON, it is stored. */
export interface PracticeRound {
  seed: number;
  size: number;
  ids: string[];
  /** Index in `ids` of the item being asked. */
  n: number;
  /** Items answered right. */
  ok: number;
  /** Items missed: they are lost in this round and come back in the next one. */
  bad: string[];
  misses: PracticeMiss[];
  /** Items of this round that were missed in the previous round (shown marked AGAIN); absent when there are none. */
  again?: string[];
}

/**
 * A new round: the previous round's misses first, then unseen items (not answered right yet) random among them, then the
 * seen ones to fill up; the drawn items are shuffled again so a round does not start with all the unseen ones in a fixed order.
 * A table round has no fill-up: a done cell stays away until every cell is done, so its last round can be shorter than 10.
 */
export function drawRound(
  exercise: RoundKind,
  allIds: readonly string[],
  right: ReadonlySet<string>,
  seed: number,
  missedBefore: readonly string[] = [],
): PracticeRound {
  const itemIds = isTableKind(exercise) && !tablePassDone(exercise, allIds, right) ? allIds.filter((id) => !right.has(id)) : allIds;
  const size = Math.min(roundSizeOf(exercise), itemIds.length);
  const missed = [...new Set(missedBefore)].filter((id) => itemIds.includes(id));
  const unseen = shuffleArray(
    itemIds.filter((id) => !right.has(id) && !missed.includes(id)),
    seed,
  );
  const seen = shuffleArray(
    itemIds.filter((id) => right.has(id) && !missed.includes(id)),
    seed + 1,
  );
  const ids = shuffleArray([...missed, ...unseen, ...seen].slice(0, size), seed + 2);
  const again = ids.filter((id) => missed.includes(id));
  return { seed, size, ids, n: 0, ok: 0, bad: [], misses: [], ...(again.length > 0 ? { again } : {}) };
}

export const roundFinished = (r: PracticeRound): boolean => r.n >= r.ids.length;
export const currentId = (r: PracticeRound): string | null => (roundFinished(r) || r.n >= r.ids.length ? null : r.ids[r.n]);

/**
 * The answer to the current item. Right: counted. Wrong: the item is lost in this round (not asked again, not counted) and
 * noted in `bad` and in the mistakes list; it comes back in the next round.
 */
export function answerRound(r: PracticeRound, correct: boolean, miss?: PracticeMiss): PracticeRound {
  const id = currentId(r);
  if (id === null) return r;
  if (correct) return { ...r, n: r.n + 1, ok: r.ok + 1 };
  const first = !r.bad.includes(id);
  return {
    ...r,
    n: r.n + 1,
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

/** The lesson bar: the average of the shares of the lesson's exercises (8, or 6 in the A2 lessons), whole percent (rounded down). */
export function lessonPracticePercent(p: LessonPractice, progress: Partial<Record<ExerciseId, ReadonlySet<string>>>): number {
  const shares = p.exercises.map((e) => exerciseShare(e.items, progress[e.id] ?? new Set()));
  return Math.floor((shares.reduce((a, b) => a + b, 0) / shares.length) * 100 + 1e-6);
}

// ---- stored rows

export interface PracticeRow {
  itemId: string;
  state: string;
  data: unknown;
}

export const rightKey = (topicId: string, exercise: RoundKind): string => `${topicId}:practice:${exercise}`;
export const roundKey = (topicId: string, exercise: RoundKind): string => `${rightKey(topicId, exercise)}:round`;
export const missedKey = (topicId: string, exercise: RoundKind): string => `${rightKey(topicId, exercise)}:missed`;

const isStrings = (v: unknown): v is string[] => Array.isArray(v) && v.every((x) => typeof x === 'string');
const isInt = (v: unknown, min: number, max: number): v is number => typeof v === 'number' && Number.isInteger(v) && v >= min && v <= max;

/** The row that stores the right items; `rightIds` is merged with what the row had, so it never shrinks. */
export function rightRow(topicId: string, exercise: RoundKind, before: ReadonlySet<string>, rightIds: readonly string[]): PracticeRow {
  const all = new Set([...before, ...rightIds]);
  return { itemId: rightKey(topicId, exercise), state: PRACTICE_STATE, data: { v: 1, right: [...all].sort() } };
}

/** The right items of an exercise from the stored rows; a missing, broken or old-shaped row gives none, unknown ids are dropped. */
export function rightFromRows(rows: readonly PracticeRow[], topicId: string, exercise: RoundKind, validIds: ReadonlySet<string>): Set<string> {
  const key = rightKey(topicId, exercise);
  const row = rows.find((r) => r.itemId === key && r.state === PRACTICE_STATE);
  const d = row?.data as { v?: unknown; right?: unknown } | null | undefined;
  if (!d || d.v !== 1 || !isStrings(d.right)) return new Set();
  return new Set(d.right.filter((id) => validIds.has(id)));
}

/** The row that stores the unfinished round (`null` clears it). */
export function roundRow(topicId: string, exercise: RoundKind, round: PracticeRound | null): PracticeRow {
  return { itemId: roundKey(topicId, exercise), state: ROUND_STATE, data: round === null ? null : { v: 1, ...round } };
}

const isMiss = (m: unknown): m is PracticeMiss => {
  const o = m as PracticeMiss | null;
  return !!o && typeof o.prompt === 'string' && typeof o.correct === 'string' && (o.given === null || typeof o.given === 'string');
};

/** The unfinished round from the stored rows, or null when there is none, it is finished, it is broken or it holds an unknown item. */
export function roundFromRows(rows: readonly PracticeRow[], topicId: string, exercise: RoundKind, validIds: ReadonlySet<string>): PracticeRound | null {
  const key = roundKey(topicId, exercise);
  const row = rows.find((r) => r.itemId === key && r.state === ROUND_STATE);
  const d = row?.data as (Partial<PracticeRound> & { v?: unknown }) | null | undefined;
  if (!d || d.v !== 1) return null;
  const { seed, size, ids, n, ok, bad, misses, again } = d;
  if (typeof seed !== 'number' || !Number.isFinite(seed)) return null;
  if (!isInt(size, 1, roundSizeOf(exercise)) || !isStrings(ids) || !isStrings(bad) || !Array.isArray(misses) || !misses.every(isMiss)) return null;
  if (!isInt(ok, 0, size - 1) || !isInt(n, 0, ids.length - 1)) return null;
  if (ids.length < size || !ids.every((id) => validIds.has(id)) || !bad.every((id) => ids.includes(id))) return null;
  if (again !== undefined && (!isStrings(again) || !again.every((id) => ids.includes(id)))) return null;
  return { seed, size, ids, n, ok, bad, misses, ...(again !== undefined ? { again } : {}) };
}

/** The row that stores the items missed in the last finished round of an exercise (they come back in the next round). */
export function missedRow(topicId: string, exercise: RoundKind, ids: readonly string[]): PracticeRow {
  return { itemId: missedKey(topicId, exercise), state: 'missed', data: { v: 1, ids: [...ids] } };
}

/** The missed items from the stored rows; a missing or broken row gives none, unknown ids are dropped. */
export function missedFromRows(rows: readonly PracticeRow[], topicId: string, exercise: RoundKind, validIds: ReadonlySet<string>): string[] {
  const key = missedKey(topicId, exercise);
  const row = rows.find((r) => r.itemId === key && r.state === 'missed');
  const d = row?.data as { v?: unknown; ids?: unknown } | null | undefined;
  if (!d || d.v !== 1 || !isStrings(d.ids)) return [];
  return d.ids.filter((id) => validIds.has(id));
}

/** Every exercise's right items from the stored rows. */
export function progressFromRows(rows: readonly PracticeRow[], p: LessonPractice): PracticeProgress {
  const out = {} as Record<ExerciseId, ReadonlySet<string>>;
  for (const id of EXERCISE_IDS) {
    const own = p.exercises.find((e) => e.id === id);
    out[id] = rightFromRows(rows, p.topic, id, new Set(own ? own.items.map((i) => i.id) : []));
  }
  return out;
}

/** A round of an exercise finished once (the A2 lesson test unlocks when all 6 have): the exercise's own `:fin` row. */
export const finKey = (topicId: string, exercise: ExerciseId): string => `${rightKey(topicId, exercise)}:fin`;
export const finRow = (topicId: string, exercise: ExerciseId): PracticeRow => ({ itemId: finKey(topicId, exercise), state: 'fin', data: { v: 1 } });
/** The best finished round of an exercise (its fill on the lesson page: 10/10 = a full task), written at every round end. */
export const exerciseBestKey = (topicId: string, exercise: ExerciseId): string => `${rightKey(topicId, exercise)}:best`;
const isScore = (v: unknown): v is { correct: number; total: number } =>
  typeof v === 'object' && v !== null && typeof (v as { correct?: unknown }).correct === 'number' && typeof (v as { total?: unknown }).total === 'number' && (v as { total: number }).total > 0;
const shareOf = (s: { correct: number; total: number }): number => Math.min(1, Math.max(0, s.correct / s.total));

/** The row for a finished round: the better of the stored best and this round (an equal score keeps the stored one). */
export function exerciseBestRow(rows: readonly PracticeRow[], topicId: string, exercise: ExerciseId, correct: number, total: number): PracticeRow {
  const was = rows.find((r) => r.itemId === exerciseBestKey(topicId, exercise) && r.state === 'best')?.data;
  const keep = isScore(was) && total > 0 && shareOf(was) >= correct / total;
  const data = keep ? { v: 1, correct: (was as { correct: number }).correct, total: (was as { total: number }).total } : { v: 1, correct, total };
  return { itemId: exerciseBestKey(topicId, exercise), state: 'best', data };
}

/**
 * The fill of an exercise's button, 0..1: its own best round; else the best of the old kinds' best rounds it also scores (rounds played
 * before the own row existed); else `coverage` (exerciseShare), so older progress never shows less than it did.
 */
export function exerciseBestShare(rows: readonly PracticeRow[], topicId: string, exercise: ExerciseId, fallbackKinds: readonly GrammarKind[], coverage = 0): number {
  const own = rows.find((r) => r.itemId === exerciseBestKey(topicId, exercise) && r.state === 'best')?.data;
  if (isScore(own)) return shareOf(own);
  const old = fallbackKinds.flatMap((k) => {
    const d = rows.find((r) => r.itemId === kindBestKey(topicId, k) && r.state === 'best')?.data;
    return isScore(d) ? [shareOf(d)] : [];
  });
  return old.length > 0 ? Math.max(...old) : coverage;
}
export const exercisesFinished = (rows: readonly PracticeRow[], p: LessonPractice): boolean =>
  p.exercises.length > 0 && p.exercises.every((e) => rows.some((r) => r.itemId === finKey(p.topic, e.id) && r.state === 'fin'));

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
export function legacyRowsAtRoundEnd(
  rows: readonly PracticeRow[],
  topicId: string,
  exercise: ExerciseId,
  correct: number,
  total: number,
  /** The A2 lessons: the old kinds of the lesson this exercise scores (lib/grammar/a2Practice.ts legacyKindsOf). */
  kinds?: readonly GrammarKind[],
): PracticeRow[] {
  const own = LEGACY_KIND[exercise];
  return (kinds ?? (own ? [own] : [])).flatMap((kind) => {
    const was = kindProgressFromRows([...rows], topicId, kind);
    // an A2 lesson may have old results that are not a best row (an unfinished old round, the old counters): they count too
    const prev = kinds ? [was.run, was.best || was.run ? null : was.legacy].reduce((b, r) => (r && r.total > 0 ? betterBest(b, { correct: r.correct, total: r.total }) : b), was.best) : was.best;
    const wasDone = !!kinds && rows.some((r) => r.itemId === `${topicId}:${kind}` && r.state === 'done');
    const out: PracticeRow[] = [{ itemId: kindBestKey(topicId, kind), state: 'best', data: betterBest(prev, { correct, total }) }];
    if (!wasDone && total > 0 && Math.round((correct / total) * 100) >= 80) out.push({ itemId: `${topicId}:${kind}`, state: 'done', data: { correct, total } });
    out.push({ itemId: kindRunKey(topicId, kind), state: 'run', data: null });
    return out;
  });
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
export function xpItemId(topicId: string, exercise: RoundKind, id: string): string {
  if (topicId !== PRACTICE_TOPIC) return `${topicId}:${id}`;
  const own = FILE.exercises.find((e) => e.id === exercise)?.items.find((i) => i.id === id)?.own === true;
  return own ? id : `${topicId}:${id}`;
}
