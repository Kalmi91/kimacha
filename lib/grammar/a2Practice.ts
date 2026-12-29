// The practice of the 24 Spanish A2 lessons (data/grammar/practice/es/<topic>.json, "format": 2): the data types, the lazy
// loading of one file when its lesson is opened, the mapping to the old stored kinds, the table cells and the lesson test draw.
// The rounds, the stored rows and the progress run on the same functions as the first practice lesson (lessonPractice.ts).
// No React here. Only types are imported from lessonPractice.ts (it imports this file for `practiceFor`).

import { shuffleArray } from '@/lib/shuffle';
import type { Letter } from './a2Markup';
import type { ExerciseId, LessonPractice, OrderItem, PText, PracticeExercise, PracticeRound, WhyPracticeItem } from './lessonPractice';
import { lessonFor, requiredKinds, scoredKinds } from './syllabus';
import type { GrammarKind } from '@/lib/games/content';

export interface A2Cat {
  name: PText;
  color: Letter;
}
export interface A2Rule {
  title: PText;
  color: Letter;
  points: PText[];
}
export interface A2Word {
  word: string;
  /** The word in the learner's language, when it is a description ("a + person") and not Spanish. */
  label?: PText;
  gloss: PText;
  example: string;
  tr: PText;
  note?: PText;
}
export interface A2WordGroup {
  title: PText;
  color: Letter;
  items: A2Word[];
}
export interface A2Diff {
  spain: string;
  latam: string;
  meaning: PText;
  note?: PText;
}
export interface A2VerbRow {
  person: PText;
  form: string;
  meaning: PText;
}
/** A cell of a table round: the person, the meaning (with `___` for the verb), the typed answer and the coloured form. */
export interface A2Cell {
  id: string;
  person: PText;
  tr: PText;
  verb: string;
  accept: string[];
  form: string;
  showVerb?: boolean;
}
/** A grid cell: a text, or a form (markup). */
export type A2GridCell = { text: PText } | { form: string };
export interface A2Table {
  id: string;
  title?: PText;
  note: PText;
  cells: A2Cell[];
  /** The grid table. */
  head?: PText[];
  rows?: A2GridCell[][];
  /** The verb-chip table: the verbs, and the chips in groups (indexes into `verbs`). */
  verbs?: { verb: string; rows: A2VerbRow[] }[];
  groups?: { title?: PText; verbs: number[] }[];
}

/** `region` is a markup line shown in the feedback (which country says it so). */
interface Regional {
  region?: string;
}
export type A2PickItem =
  | ({ id: string; cat: number; rule: PText; example: string } & Regional)
  /** `options`: keys of the lesson's `reasons`, the first is the right one; without it the tiles are the lesson's categories. */
  | ({ id: string; cat: number; sentence: string; tr: PText; why: PText; options?: string[] } & Regional);
export type A2MatchItem = {
  id: string;
  cat: number;
  tr: PText;
  sentence: string;
  /** `options[0]` is the right one. */
  options: string[];
  why: PText;
  /** Why `options[i + 1]` is wrong. */
  wrong: PText[];
} & Regional;
export type A2WhyItem = WhyPracticeItem & Regional;
export type A2OrderItem = OrderItem & Regional;
export type A2TransItem = (
  | { id: string; dir: 'toEs'; prompt: PText; model: string; accept: string[] }
  | { id: string; dir: 'fromEs'; sentence: string; model: PText; accept: { en: string[]; hu?: string[]; de?: string[] } }
) & { cat: number; why: PText } & Regional;
export type A2TransformItem = {
  id: string;
  sentence: string;
  tr: PText;
  to: PText;
  color: Letter;
  model: string;
  accept: string[];
  why: PText;
} & Regional;

export interface A2Lesson {
  title: PText;
  sub: PText;
  color: Letter;
  cats: A2Cat[];
  /** Finer reasons than the categories, for the pick items with `options` (por-para: the uses of one word against each other). */
  reasons?: Record<string, PText>;
  ask: PText;
  askRule: PText;
  rules: A2Rule[];
  words: A2WordGroup[];
  mix: [A2Word, A2Word][];
  diff: A2Diff[];
  tables: A2Table[];
}

// ---- loading: one file per lesson, read only when its lesson is opened (the bundle start parses none of them)

interface RawA2File extends A2Lesson {
  format: 2;
  topic: string;
  exercises: { id: ExerciseId; title: PText; items: unknown[] }[];
}

const LOADERS: Record<string, () => unknown> = {
  'combinacion-pronombres': () => require('@/data/grammar/practice/es/combinacion-pronombres.json'),
  'comparativos-superlativos': () => require('@/data/grammar/practice/es/comparativos-superlativos.json'),
  cuantificadores: () => require('@/data/grammar/practice/es/cuantificadores.json'),
  diminutivos: () => require('@/data/grammar/practice/es/diminutivos.json'),
  'futuro-simple': () => require('@/data/grammar/practice/es/futuro-simple.json'),
  'haber-impersonal-tiempos': () => require('@/data/grammar/practice/es/haber-impersonal-tiempos.json'),
  'imperativo-afirmativo': () => require('@/data/grammar/practice/es/imperativo-afirmativo.json'),
  'imperativo-negativo': () => require('@/data/grammar/practice/es/imperativo-negativo.json'),
  'imperativo-pronombres': () => require('@/data/grammar/practice/es/imperativo-pronombres.json'),
  imperfecto: () => require('@/data/grammar/practice/es/imperfecto.json'),
  'indefinido-irregular': () => require('@/data/grammar/practice/es/indefinido-irregular.json'),
  'indefinido-regular': () => require('@/data/grammar/practice/es/indefinido-regular.json'),
  indefinidos: () => require('@/data/grammar/practice/es/indefinidos.json'),
  'llevar-traer-ir-venir': () => require('@/data/grammar/practice/es/llevar-traer-ir-venir.json'),
  'marcadores-temporales': () => require('@/data/grammar/practice/es/marcadores-temporales.json'),
  'numerales-ordinales': () => require('@/data/grammar/practice/es/numerales-ordinales.json'),
  'pedir-preguntar': () => require('@/data/grammar/practice/es/pedir-preguntar.json'),
  'perfecto-vs-indefinido': () => require('@/data/grammar/practice/es/perfecto-vs-indefinido.json'),
  perfecto: () => require('@/data/grammar/practice/es/perfecto.json'),
  'por-para': () => require('@/data/grammar/practice/es/por-para.json'),
  'pronombres-preposicion': () => require('@/data/grammar/practice/es/pronombres-preposicion.json'),
  'saber-conocer': () => require('@/data/grammar/practice/es/saber-conocer.json'),
  'verbos-como-gustar': () => require('@/data/grammar/practice/es/verbos-como-gustar.json'),
  'verbos-reflexivos': () => require('@/data/grammar/practice/es/verbos-reflexivos.json'),
};

/** The 24 lessons of this engine. */
export const A2_TOPICS: readonly string[] = Object.keys(LOADERS);
export const isA2Topic = (topicId: string): boolean => Object.prototype.hasOwnProperty.call(LOADERS, topicId);

/** The old stored kinds each exercise also scores (a lesson only has the kinds that have items in it). */
const LEGACY_OF: Partial<Record<ExerciseId, readonly GrammarKind[]>> = {
  pick: ['choice', 'article', 'spot', 'noun'],
  match: ['match'],
  why: ['why'],
  order: ['order'],
  trans: ['form', 'dictation', 'write', 'opencloze', 'bank'],
  transform: ['transform', 'fix'],
};

/** The old kinds of THIS lesson that a round of the exercise scores. */
export function legacyKindsOf(exercise: ExerciseId, lessonKinds: readonly GrammarKind[]): GrammarKind[] {
  return (LEGACY_OF[exercise] ?? []).filter((k) => lessonKinds.includes(k));
}

/** The practice of one of the 24 lessons, `null` for any other. */
export function resolveA2(topicId: string): LessonPractice | null {
  const load = LOADERS[topicId];
  if (!load) return null;
  const raw = load() as RawA2File;
  if (raw.format !== 2 || raw.topic !== topicId) throw new Error(`practice: ${topicId} is not a format 2 lesson file`);
  const { exercises, ...rawA2 } = raw;
  // FB852: the Mexican norm has no vosotros, so a table round never asks for it; the displayed table keeps its row
  const a2 = { ...rawA2, tables: rawA2.tables.map((tb) => ({ ...tb, cells: tb.cells.filter((c) => !/^vosotr/i.test(c.person.en)) })) };
  const lesson = lessonFor('es', topicId);
  const kinds = lesson ? [...new Set([...requiredKinds(lesson), ...scoredKinds(lesson)])] : [];
  const none: PText = { en: '' };
  return {
    topic: topicId,
    // the page of the first practice lesson is not used here: the lesson page reads `a2`
    page: {
      title: raw.title,
      tenseNames: [raw.cats[0].name, (raw.cats[1] ?? raw.cats[0]).name],
      sections: { rules: none, words: none, change: none, forms: none },
      hints: { words: none, forms: none },
      rules: [],
      example: { parts: [], tr: none },
      words: [],
      change: [],
    },
    exercises: exercises as unknown as PracticeExercise[],
    a2: a2 as A2Lesson,
    legacyKinds: kinds,
  };
}

// ---- tables

/** `table1`, `table2` ... the id of a table round, as the data names the tables. */
export const tableKindOf = (t: A2Table): `table${number}` => t.id as `table${number}`;

export function tableOf(a2: A2Lesson, kind: string): A2Table | undefined {
  return a2.tables.find((t) => t.id === kind);
}

// ---- the lesson test: each exercise twice, shuffled, the first 10 (the draft's rule), the items of an exercise drawn at random

export const A2_TEST_SIZE = 10;

export function drawTestRound(p: LessonPractice, seed: number): PracticeRound {
  const kinds = shuffleArray(
    p.exercises.flatMap((e) => [e.id, e.id]),
    seed,
  ).slice(0, A2_TEST_SIZE);
  const ids = shuffleArray(
    [...new Set(kinds)].flatMap((id, k) => {
      const want = kinds.filter((x) => x === id).length;
      const items = p.exercises.find((e) => e.id === id)!.items as { id: string }[];
      return shuffleArray(
        items.map((i) => i.id),
        seed + 1 + k,
      ).slice(0, want);
    }),
    seed + 99,
  );
  return { seed, size: ids.length, ids, n: 0, ok: 0, bad: [], misses: [] };
}
