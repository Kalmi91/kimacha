// The grammar
// end-of-lesson test. 10 questions from the lesson's OWN items (the lesson's sentences are allowed),
// of mixed kinds; the pass mark is 80% (as for the level exam); the test does NOT count toward the lesson's
// % (lib/grammar/lessonScore.ts), it gets a separate "Test passed" badge; failing locks nothing.
//
// Storage is in the existing `grammar-course` game_progress table, one row per lesson:
//   `${topic}:lessontest`  state 'passed' | 'failed'  data LessonTestResult
// `lessonScoresByTopic` (lesson %) and `doneGrammarTopicProgress` (done flag) do not read this row
// (different row shape, different state), so the test does not affect the lesson's %. No new table.

import { examPassed, EXAM_PASS_PCT } from '@/lib/exam/score';
import {
  isFormItem,
  isMarkItem,
  isMatchItem,
  isOrderItem,
  isSpotItem,
  isTransformItem,
  isTrialItem,
  isWhyItem,
  type GrammarItem,
  type GrammarKind,
  type GrammarTopicData,
} from '@/lib/games/content';
import { buildGrammarRound, grammarRoundItemKind, isChoiceRoundItem, type GrammarRoundItem } from '@/lib/games/grammarChoice';
import { scoredKinds } from '@/lib/grammar/syllabus';
import { kindProgressFromRows } from '@/lib/grammar/lessonScore';
import { TENSE_NAMES, type ContentLang } from '@/lib/grammar/lessonTypes';
import { t } from '@/lib/i18n';
import { orderDistractors } from '@/lib/grammar/orderTiles';
import { tileWords } from '@/lib/sentenceCards';
import { hashString, shuffleArray, shuffleOptions } from '@/lib/shuffle';
import { huPairMap, huPairTexts } from '@/lib/grammar/huPairs';
import { fixedSentence } from '@/components/grammar/NewKinds';
import { termDefinition } from '@/lib/grammar/termDefinitions';
import { trGivesAway } from '@/lib/grammar/whyTranslation';
import { formDetail, formTask, splitAtWord, trText, whyNotOf, withoutRepeat, type QuestionDetail } from '@/lib/grammar/resultDetail';

export const LESSON_TEST_SIZE = 10;
export const LESSON_TEST_PASS_PCT = EXAM_PASS_PCT;

const KEY_SUFFIX = ':lessontest';
export const lessonTestKey = (topicId: string) => `${topicId}${KEY_SUFFIX}`;

/** The saved test result of one lesson. */
export interface LessonTestResult {
  /** Whether it has been passed at least once (a retry does not take this away). */
  passed: boolean;
  /** The best score, whole percent. */
  best: number;
  bestAt: string;
  /** The score of the latest attempt, whole percent. */
  last: number;
  lastAt: string;
  /** Ids of the items missed in the latest attempt: the next attempt pulls these forward. */
  missed: string[];
  /** Ids asked in the current pass over the lesson's questions: the next test asks the others first. Absent in results saved before. */
  asked?: string[];
}

type Row = { itemId: string; state: string; data: unknown };

function isResult(data: unknown): data is LessonTestResult {
  const d = data as Partial<LessonTestResult> | null | undefined;
  return !!d && typeof d.passed === 'boolean' && typeof d.best === 'number' && typeof d.last === 'number';
}

/** Merges a new attempt into the earlier result: the pass and the best score are not lost. */
export function mergeLessonTestResult(
  prev: LessonTestResult | null | undefined,
  correct: number,
  total: number,
  date: string,
  missed: string[]
): LessonTestResult {
  const pct = total > 0 ? Math.floor((correct * 100) / total) : 0;
  const passed = examPassed(correct, total);
  if (!prev) return { passed, best: pct, bestAt: date, last: pct, lastAt: date, missed };
  const better = pct > prev.best;
  return {
    passed: prev.passed || passed,
    best: better ? pct : prev.best,
    bestAt: better ? date : prev.bestAt,
    last: pct,
    lastAt: date,
    missed,
  };
}

/** The ids asked in the current pass after a test: once every question of the lesson was asked, a new pass starts with this test. */
export function askedAfterTest(lesson: GrammarTopicData, before: Iterable<string>, now: readonly string[], learnedLang: string, contentLang: string): string[] {
  const pool = buildLessonTest(lesson, { seed: 1, learnedLang, contentLang, size: Number.MAX_SAFE_INTEGER }).map((q) => q.id);
  const asked = new Set([...before, ...now]);
  return pool.every((id) => asked.has(id)) ? [...now] : pool.filter((id) => asked.has(id));
}

/** A lesson's test result from the progress rows, or null if it has not been tested yet. */
export function lessonTestFromRows(rows: Row[], topicId: string): LessonTestResult | null {
  const key = lessonTestKey(topicId);
  for (const row of rows) {
    if (row.itemId === key && isResult(row.data)) return row.data;
  }
  return null;
}

/** The lessons whose test the learner has passed (for the syllabus list's "Test passed" badge). */
export function lessonTestPassedTopics(rows: Row[]): Set<string> {
  const out = new Set<string>();
  for (const row of rows) {
    if (!row.itemId.endsWith(KEY_SUFFIX) || !isResult(row.data) || !row.data.passed) continue;
    out.add(row.itemId.slice(0, -KEY_SUFFIX.length));
  }
  return out;
}

function hadRound(rows: Row[], topicId: string, kind: GrammarKind): boolean {
  const p = kindProgressFromRows(rows, topicId, kind);
  if (p.best || p.legacy) return true;
  // The "done" row: `${topic}:${kind}` (a round of >= 80%) or the old whole-lesson row (`${topic}`).
  return rows.some((r) => r.state === 'done' && (r.itemId === `${topicId}:${kind}` || r.itemId === topicId));
}

/** The test button is enabled once there has been a completed round of EVERY exercise kind of the lesson (the ones counting toward the %). */
export function lessonTestUnlocked(lesson: GrammarTopicData, rows: Row[], topicId: string): boolean {
  const kinds = scoredKinds(lesson);
  return kinds.length > 0 && kinds.every((k) => hadRound(rows, topicId, k));
}

// ---------------------------------------------------------------------------
// The questions. The lesson items appear on the exam cards (components/exam/*): there,
// a correct answer gets no feedback and after a wrong one the correct answer is shown; the explanation
// (the lesson's `why`) comes on the result sheet for the missed items.

export type LessonTestView =
  | { card: 'choice'; heading: string; text: string; tr?: string; options: string[]; correctIndex: number }
  | { card: 'type'; prompt: string; hint?: string; answer: string; accept?: string[]; sentence: boolean; keepUmlauts?: boolean; term?: { text: string; definition: string } }
  | { card: 'tiles'; prompt: string; answerTokens: string[]; sentence: string; acceptTokens?: string[][]; distractors?: string[] }
  | { card: 'match'; pairs: { left: string; right: string }[] };

export interface LessonTestQuestion {
  id: string;
  kind: GrammarKind;
  view: LessonTestView;
  /** The result sheet row: what was asked, what is correct (empty: no single answer), and why. */
  review: { question: string; answer: string; why?: string };
  /** FB549: the whole sentence in the learned language, read aloud after the answer; none for a form or a match. */
  say?: string;
  /** What the level test's result card shows besides `review`: translation, why-not texts, the form table (lib/grammar/resultDetail.ts). */
  detail?: QuestionDetail;
}

interface Ctx {
  topic: GrammarTopicData;
  learnedLang: string;
  contentLang: string;
  seed: number;
}

function toQuestion(r: GrammarRoundItem, ctx: Ctx): LessonTestQuestion | null {
  const s = t();
  const kind = grammarRoundItemKind(r);
  const pick = (l: Record<string, string>) => l[ctx.contentLang] ?? l.en;
  const optionSeed = (id: string) => hashString(`${ctx.topic.topic}:${id}:${ctx.seed}:test`);

  if (isChoiceRoundItem(r)) {
    const it = r.item;
    if (r.options.length < 2 || r.correctIndex < 0) return null;
    if (isMarkItem(it)) {
      return {
        id: it.id,
        kind,
        view: {
          card: 'choice',
          heading: s.games.grammarChoice.markPrompt(s.games.grammarChoice.wordClass[it.target] ?? it.target),
          text: it.sentence,
          options: r.options,
          correctIndex: r.correctIndex,
        },
        review: { question: it.sentence, answer: r.options[r.correctIndex], why: pick(it.why) },
        say: it.sentence,
        detail: {
          examples: it.examples,
          filled: splitAtWord(it.sentence, r.options[r.correctIndex], it.answerIndex ?? 0) ?? undefined,
          tr: trText(it.tr, pick, it.sentence),
          whyNot: whyNotOf(r.options, r.correctIndex, (o) => (it.wrong?.[o] ? withoutRepeat(pick(it.wrong[o]), it.sentence) : undefined)),
        },
      };
    }
    if (!it.sentence.includes('___')) return null;
    const filled = it.sentence.replace('___', r.options[r.correctIndex]);
    const gapAt = it.sentence.indexOf('___');
    return {
      id: it.id,
      kind,
      view: { card: 'choice', heading: s.exam.chooseGap, text: it.sentence, options: r.options, correctIndex: r.correctIndex },
      review: { question: it.sentence, answer: filled, why: pick(it.why) },
      say: filled,
      detail: {
        examples: it.examples,
        filled: { before: it.sentence.slice(0, gapAt), word: r.options[r.correctIndex], after: it.sentence.slice(gapAt + 3) },
        tr: trText(it.tr, pick, filled),
        whyNot: whyNotOf(r.options, r.correctIndex, (o) => (it.wrong?.[o] ? withoutRepeat(pick(it.wrong[o]), filled, r.options[r.correctIndex]) : undefined)),
      },
    };
  }

  const item = r.item;
  if (isMatchItem(item)) {
    if (item.pairs.length < 2) return null;
    // The pair {es, en} is literally Spanish/English; the left side of the exam card is the LEARNED language.
    const learnedIsEn = ctx.learnedLang === 'en';
    // A Hungarian speaker gets the right side in Hungarian when every pair has a text in the lesson's sidecar.
    const hu = ctx.contentLang === 'hu' ? huPairTexts(item, huPairMap(ctx.learnedLang, ctx.topic.topic)) : null;
    const pairs = item.pairs.map((p, i) => ({
      left: learnedIsEn ? p.en : p.es,
      right: hu ? hu[i] : learnedIsEn ? p.es : p.en,
    }));
    return {
      id: item.id,
      kind,
      view: { card: 'match', pairs },
      review: { question: pairs.map((p) => `${p.left} = ${p.right}`).join(' · '), answer: '' },
    };
  }
  if (isFormItem(item)) {
    const table = ctx.topic.body.find((b) => b.kind === 'table' && b.id === item.table);
    const tableBlock = table && table.kind === 'table' ? table : undefined;
    const task = formTask(item, tableBlock, pick);
    const definition = termDefinition(item.verb, ctx.contentLang as ContentLang);
    const term = definition && task.termText && task.question.includes(task.termText) ? { text: task.termText, definition } : undefined;
    return {
      id: item.id,
      kind,
      view: {
        card: 'type',
        prompt: task.question,
        answer: item.answer,
        accept: item.accept,
        sentence: false,
        // German: the umlaut and the ß of the inflected form are the thing asked (Väter), like in the form drill.
        ...(ctx.learnedLang === 'de' ? { keepUmlauts: true } : {}),
        // FB861: a known grammar term in the question is tappable and shows its definition.
        ...(term ? { term } : {}),
      },
      review: { question: task.question, answer: item.answer },
      detail: formDetail(item, tableBlock, ctx.topic.body, pick, ctx.learnedLang, ctx.contentLang as ContentLang),
    };
  }
  if (isWhyItem(item)) {
    const sh = shuffleOptions(
      item.options.map((o) => pick(o.text)),
      item.correctIndex,
      optionSeed(item.id)
    );
    const tr = trText(item.tr, pick, item.es);
    const heading = item.target ? s.games.grammarChoice.whyQuestion(item.target) : s.lessonTest.whyHeading;
    return {
      id: item.id,
      kind,
      view: {
        card: 'choice',
        heading,
        text: item.es,
        // FB913: the learner has to understand the sentence before the question about it
        ...(tr && !trGivesAway(tr, sh.options, sh.correctIndex) ? { tr } : {}),
        options: sh.options,
        correctIndex: sh.correctIndex,
      },
      // The result sheet also shows the question text, not just the sentence.
      review: { question: `${heading}\n${item.es}`, answer: sh.options[sh.correctIndex], why: pick(item.tr) },
      say: item.es,
      detail: {
        tr,
        ...(item.because ? { because: pick(item.because) } : {}),
        whyNot: whyNotOf(sh.options, sh.correctIndex, (o) => {
          const opt = item.options.find((x) => pick(x.text) === o);
          return opt?.wrong ? pick(opt.wrong) : undefined;
        }),
      },
    };
  }
  if (isTransformItem(item)) {
    const tense = pick(TENSE_NAMES[item.tense.to]);
    // an English lesson: the sentence to rewrite is prompt.en, prompt.es is only its Spanish translation
    const sentence = ctx.learnedLang === 'en' ? item.prompt.en : item.prompt.es;
    return {
      id: item.id,
      kind,
      view: {
        card: 'type',
        prompt: sentence,
        hint: s.grammar.rewriteTo(`*${tense}*`),
        answer: item.answer,
        accept: item.accept,
        sentence: true,
      },
      review: { question: sentence, answer: item.answer, why: withoutRepeat(pick(item.why), item.answer) },
      say: item.answer,
    };
  }
  if (isSpotItem(item)) {
    const words = item.es.split(/\s+/).filter(Boolean);
    if (item.wrongIndex < 0 || item.wrongIndex >= words.length || item.options.length < 2) return null;
    const marked = words.map((w, i) => (i === item.wrongIndex ? `«${w}»` : w)).join(' ');
    const sh = shuffleOptions(
      item.options.map((o) => (o === '' ? s.grammar.spotDelete : o)),
      item.correctIndex,
      optionSeed(item.id)
    );
    const fixed = fixedSentence(item.es, item.wrongIndex, item.options[item.correctIndex]);
    return {
      id: item.id,
      kind,
      view: { card: 'choice', heading: s.grammar.spotPickFix, text: marked, options: sh.options, correctIndex: sh.correctIndex },
      review: { question: item.es, answer: fixed, why: pick(item.explain) },
      say: fixed,
      detail: { tr: trText(item.tr, pick, fixed) },
    };
  }
  if (isOrderItem(item)) {
    const answerTokens = tileWords(item.es);
    if (answerTokens.length < 2) return null;
    return {
      id: item.id,
      kind,
      view: {
        card: 'tiles',
        prompt: pick(item.prompt),
        answerTokens,
        sentence: item.es,
        ...(item.accept?.length ? { acceptTokens: item.accept.map(tileWords) } : {}),
        distractors: orderDistractors(item, ctx.topic.items),
      },
      review: { question: pick(item.prompt), answer: item.es },
      // no `say`: the word order task is never read aloud (FB671)
    };
  }
  // Dictation would require listening, and the test (like the exam) runs without sound: it is left out.
  // Sentence writing (`write`) is a trial kind outside the test too.
  return null;
}

/** One question from a single lesson item (the Practice run builds generated form tasks this way); null if the item has no usable card. */
export function questionOfItem(item: GrammarItem, lesson: GrammarTopicData, learnedLang: string, contentLang: string, seed: number): LessonTestQuestion | null {
  return toQuestion({ item } as unknown as GrammarRoundItem, { topic: lesson, learnedLang, contentLang, seed });
}

interface BuildLessonTestOptions {
  seed: number;
  learnedLang: string;
  contentLang: string;
  size?: number;
  /** Items missed in the previous attempt: they move to the front among the fresh items. */
  missedBefore?: ReadonlySet<string>;
  /** Items already asked (retry): the system draws from the not-yet-seen ones first, "10 new items". */
  avoid?: ReadonlySet<string>;
}

/**
 * The test: built from the lesson's items (without the temporary trial items), cycling
 * through the kinds so it is mixed. Within a kind a fresh item precedes an already seen one, and within
 * that, one missed in the previous attempt precedes the rest. If the lesson has fewer items than `size`,
 * there are as many questions as there are items.
 */
export function buildLessonTest(lesson: GrammarTopicData, opts: BuildLessonTestOptions): LessonTestQuestion[] {
  const { seed, size = LESSON_TEST_SIZE, missedBefore, avoid } = opts;
  const ctx: Ctx = { topic: lesson, learnedLang: opts.learnedLang, contentLang: opts.contentLang, seed };

  const groups = new Map<GrammarKind, LessonTestQuestion[]>();
  for (const r of buildGrammarRound(lesson, seed)) {
    if (isTrialItem(r.item)) continue;
    const q = toQuestion(r, ctx);
    if (!q) continue;
    const list = groups.get(q.kind) ?? [];
    list.push(q);
    groups.set(q.kind, list);
  }

  const queues: LessonTestQuestion[][] = [];
  for (const kind of shuffleArray([...groups.keys()], seed)) {
    const shuffled = shuffleArray(groups.get(kind) ?? [], seed + hashString(kind));
    // rank: 0 fresh+missed, 1 fresh, 2 seen+missed, 3 seen (stable, sorted into buckets by hand)
    const buckets: LessonTestQuestion[][] = [[], [], [], []];
    for (const q of shuffled) buckets[(avoid?.has(q.id) ? 2 : 0) + (missedBefore?.has(q.id) ? 0 : 1)].push(q);
    queues.push(buckets.flat());
  }

  const picked: LessonTestQuestion[] = [];
  for (let round = 0; picked.length < size; round++) {
    let any = false;
    for (const queue of queues) {
      if (picked.length >= size) break;
      if (round < queue.length) {
        picked.push(queue[round]);
        any = true;
      }
    }
    if (!any) break;
  }
  return shuffleArray(picked, seed + 1);
}

/** How many questions the lesson's test has (for the line under the button): `LESSON_TEST_SIZE`, or fewer if the lesson has fewer items. */
export function lessonTestSize(lesson: GrammarTopicData, learnedLang: string, contentLang: string): number {
  // the lesson screen asks on every render, and building the test walks every item (30-100 ms for articulos-genero on the emulator)
  let byLangs = testSizeCache.get(lesson);
  if (!byLangs) {
    byLangs = new Map();
    testSizeCache.set(lesson, byLangs);
  }
  const key = `${learnedLang}/${contentLang}`;
  let size = byLangs.get(key);
  if (size === undefined) {
    size = buildLessonTest(lesson, { seed: 1, learnedLang, contentLang }).length;
    byLangs.set(key, size);
  }
  return size;
}
const testSizeCache = new WeakMap<GrammarTopicData, Map<string, number>>();
