import { a2CellRight, a2TransformRight, a2TransRight } from '../a2Answers';
import { parseMarkup } from '../a2Markup';
import { A2_TEST_SIZE, A2_TOPICS, drawTestRound, legacyKindsOf, type A2MatchItem, type A2OrderItem, type A2PickItem, type A2TransformItem, type A2TransItem, type A2WhyItem } from '../a2Practice';
import {
  PRACTICE_TOPIC,
  TABLE_ROUND_SIZE,
  answerRound,
  currentId,
  drawRound,
  exerciseShare,
  exercisesFinished,
  finRow,
  fromEsAccept,
  legacyRowsAtRoundEnd,
  lessonPracticePercent,
  practiceFor,
  rightFromRows,
  rightRow,
  roundEntries,
  roundFinished,
  roundFromRows,
  roundRow,
  xpItemId,
  type ExerciseId,
  type PracticeRow,
} from '../lessonPractice';
import { lessonScore, kindProgressFromRows, lessonScoresByTopic } from '../lessonScore';
import { doneGrammarTopicProgress, lessonFor, scoredKinds } from '../syllabus';


describe.each(A2_TOPICS)('the data of %s', (topic) => {
  const p = practiceFor('es', topic)!;
  const a2 = p.a2!;
  const items = (id: ExerciseId) => (p.exercises.find((e) => e.id === id)?.items ?? []) as unknown[]; // an exercise can be taken out of a lesson (FB839, FB847)

  it('has unique ids and parsable markup everywhere', () => {
    const ids = [...roundEntries(p, 'test').keys(), ...a2.tables.flatMap((t) => t.cells.map((c) => c.id))];
    expect(new Set(ids).size).toBe(ids.length);
    const texts = (v: unknown): string[] => (typeof v === 'string' ? [v] : v && typeof v === 'object' ? Object.values(v).flatMap(texts) : []);
    for (const e of roundEntries(p, 'test').values()) for (const v of texts(e.item)) expect(() => parseMarkup(v)).not.toThrow();
  });

  it('has valid categories, answers and unchanged sentences that are not accepted', () => {
    for (const it of items('pick') as A2PickItem[]) expect(it.cat >= 0 && it.cat < a2.cats.length).toBe(true);
    for (const it of items('match') as A2MatchItem[]) {
      expect(it.options).toHaveLength(it.wrong.length + 1);
      expect(it.sentence).toContain('___');
    }
    for (const it of items('why') as A2WhyItem[]) expect(it.correct >= 0 && it.correct < it.options.length).toBe(true);
    for (const it of items('order') as A2OrderItem[]) expect(it.accept.length > 0 && it.accept.every((a) => a.length === it.accept[0].length)).toBe(true);
    for (const it of items('transform') as A2TransformItem[]) {
      expect(it.accept.length).toBeGreaterThan(0);
      expect(a2TransformRight(it, it.sentence, false)).toBe(false);
      for (const a of it.accept) expect({ id: it.id, a, ok: a2TransformRight(it, a, false) }).toEqual({ id: it.id, a, ok: true });
    }
    for (const it of items('trans') as A2TransItem[]) {
      for (const lang of ['en', 'hu', 'de']) {
        const list = it.dir === 'toEs' ? it.accept : fromEsAccept(it as never, lang);
        expect(list.length).toBeGreaterThan(0);
        for (const a of list) expect({ id: it.id, lang, a, ok: a2TransRight(it, a, lang, false) }).toEqual({ id: it.id, lang, a, ok: true });
        expect(a2TransRight(it, 'zzz', lang, false)).toBe(false);
      }
    }
    for (const tb of a2.tables) {
      expect(tb.cells.length).toBeGreaterThan(0);
      for (const c of tb.cells) {
        expect(c.accept.length).toBeGreaterThan(0);
        expect(a2CellRight(c, c.accept[0], false)).toBe(true);
        expect(a2CellRight(c, 'zzz', false)).toBe(false);
      }
    }
  });

  it('pays XP under `${topic}:${id}` for every item, cells too', () => {
    for (const [id, e] of roundEntries(p, 'test')) expect(xpItemId(topic, e.view as ExerciseId, id)).toBe(`${topic}:${id}`);
    for (const tb of a2.tables) for (const c of tb.cells) expect(xpItemId(topic, tb.id as never, c.id)).toBe(`${topic}:${c.id}`);
  });
});

describe('the xp ids of the first practice lesson are as before', () => {
  it('keeps the old own ids and prefixes the others', () => {
    expect(xpItemId(PRACTICE_TOPIC, 'pick', 'pick-1')).toBe(`${PRACTICE_TOPIC}:pick-1`);
    const raw = require('@/data/grammar/practice/es/indefinido-imperfecto.json') as { exercises: { id: ExerciseId; items: { id: string; own?: true }[] }[] };
    const ex = raw.exercises.find((e) => e.items.some((i) => i.own))!;
    const own = ex.items.find((i) => i.own)!;
    expect(xpItemId(PRACTICE_TOPIC, ex.id, own.id)).toBe(own.id);
  });
});

describe('the old stored kinds of the A2 lessons', () => {
  it.each(A2_TOPICS)('%s: finishing the 6 exercises at 100% makes the lesson done and 100%', (topic) => {
    const p = practiceFor('es', topic)!;
    const lesson = lessonFor('es', topic)!;
    let rows: PracticeRow[] = [];
    const put = (more: PracticeRow[]) => {
      rows = [...rows.filter((r) => !more.some((m) => m.itemId === r.itemId)), ...more];
    };
    expect(exercisesFinished(rows, p)).toBe(false);
    expect(doneGrammarTopicProgress('es', rows).get(topic)).toBeUndefined();
    for (const e of p.exercises) {
      const ids = e.items.map((i) => i.id);
      put([rightRow(topic, e.id, new Set(), ids)]);
      put(legacyRowsAtRoundEnd(rows, topic, e.id, 10, 10, legacyKindsOf(e.id, p.legacyKinds!)));
      put([finRow(topic, e.id)]);
    }
    expect(exercisesFinished(rows, p)).toBe(true);
    expect(doneGrammarTopicProgress('es', rows).get(topic)?.state).toBe('done');
    expect(lessonScoresByTopic(rows, () => scoredKinds(lesson)).get(topic)).toBe(100);
    expect(lessonScore(scoredKinds(lesson).map((k) => kindProgressFromRows(rows, topic, k)))).toBe(100);
    const progress = Object.fromEntries(p.exercises.map((e) => [e.id, rightFromRows(rows, topic, e.id, new Set(e.items.map((i) => i.id)))]));
    expect(lessonPracticePercent(p, progress)).toBe(100);
  });

  it('writes a row for every old kind the lesson has, not for the kinds it has no items of, and never lowers a best', () => {
    const p = practiceFor('es', 'saber-conocer')!;
    const kinds = p.legacyKinds!;
    const rows = legacyRowsAtRoundEnd([], 'saber-conocer', 'trans', 9, 10, legacyKindsOf('trans', kinds));
    const written = new Set(rows.filter((r) => r.state === 'best').map((r) => r.itemId.split(':')[1]));
    expect(written).toEqual(new Set(['form', 'dictation', 'write', 'opencloze', 'bank'].filter((k) => kinds.includes(k as never))));
    const prev: PracticeRow[] = [{ itemId: 'saber-conocer:match:best', state: 'best', data: { correct: 10, total: 10 } }];
    const again = legacyRowsAtRoundEnd(prev, 'saber-conocer', 'match', 3, 10, legacyKindsOf('match', kinds));
    expect(again.find((r) => r.state === 'best')?.data).toEqual({ correct: 10, total: 10 });
    expect(again.some((r) => r.state === 'done')).toBe(false);
    expect(again.find((r) => r.state === 'run')?.data).toBeNull();
  });

  it('never lowers an old result that is only an old counter or an unfinished old round, and keeps an old done row', () => {
    const score = (rows: PracticeRow[]) => lessonScore([kindProgressFromRows(rows, 'saber-conocer', 'match')]);
    const after = (old: PracticeRow[]) => {
      const more = legacyRowsAtRoundEnd(old, 'saber-conocer', 'match', 9, 10, ['match']);
      return [...old.filter((r) => !more.some((m) => m.itemId === r.itemId)), ...more];
    };
    const counter: PracticeRow[] = [
      { itemId: 'saber-conocer:match:answered', state: 'count', data: 20 },
      { itemId: 'saber-conocer:match:correct', state: 'count', data: 19 },
    ];
    const run: PracticeRow[] = [{ itemId: 'saber-conocer:match:run', state: 'run', data: { seed: 1, ids: ['a'], index: 19, correct: 19, total: 20 } }];
    for (const old of [counter, run]) {
      expect(score(old)).toBe(95);
      expect(score(after(old))).toBe(95);
    }
    const done: PracticeRow[] = [{ itemId: 'saber-conocer:match', state: 'done', data: { correct: 40, total: 40 } }];
    expect(after(done).find((r) => r.state === 'done')?.data).toEqual({ correct: 40, total: 40 });
  });

  it('keeps the rows of the first practice lesson as they were', () => {
    const rows = legacyRowsAtRoundEnd([], PRACTICE_TOPIC, 'match', 8, 10);
    expect(rows.map((r) => r.state)).toEqual(['best', 'done', 'run']);
    expect(legacyRowsAtRoundEnd([], PRACTICE_TOPIC, 'pick', 8, 10)).toEqual([]);
  });
});

describe('the lesson test draw', () => {
  it.each(A2_TOPICS)('%s: 10 items from the 6 exercises, each at most twice', (topic) => {
    const p = practiceFor('es', topic)!;
    const entries = roundEntries(p, 'test');
    for (const seed of [1, 2, 3, 99, 12345]) {
      const r = drawTestRound(p, seed);
      expect(r.size).toBe(A2_TEST_SIZE);
      expect(r.ids).toHaveLength(A2_TEST_SIZE);
      expect(new Set(r.ids).size).toBe(A2_TEST_SIZE);
      const per: Record<string, number> = {};
      for (const id of r.ids) {
        const view = entries.get(id)!.view;
        per[view] = (per[view] ?? 0) + 1;
      }
      expect(Object.values(per).every((n) => n >= 1 && n <= 2)).toBe(true);
      expect(Object.keys(per).length).toBeGreaterThanOrEqual(5);
    }
  });

  it('is scored by the first try: a missed item comes back but stays a miss', () => {
    const p = practiceFor('es', 'saber-conocer')!;
    let r = drawTestRound(p, 5);
    r = answerRound(r, false);
    r = answerRound(r, true);
    expect(r.bad).toHaveLength(1);
    while (!roundFinished(r)) r = answerRound(r, true);
    expect(r.size - r.bad.length).toBe(9);
  });
});

describe('the table rounds', () => {
  it('draw up to 10 cells, only ones not done yet, and store their right cells and their unfinished round like an exercise', () => {
    const p = practiceFor('es', 'saber-conocer')!;
    const tb = p.a2!.tables[0];
    const ids = [...roundEntries(p, 'table1').keys()];
    expect(ids).toEqual(tb.cells.map((c) => c.id));
    const seen = new Set(ids.slice(0, 5));
    const r = drawRound('table1', ids, seen, 4);
    expect(r.size).toBe(Math.min(TABLE_ROUND_SIZE, ids.length - seen.size));
    expect(r.ids.filter((i) => !seen.has(i))).toHaveLength(r.size);
    const rows: PracticeRow[] = [rightRow('saber-conocer', 'table1', new Set(), [ids[0]]), roundRow('saber-conocer', 'table1', answerRound(r, true))];
    expect([...rightFromRows(rows, 'saber-conocer', 'table1', new Set(ids))]).toEqual([ids[0]]);
    expect(roundFromRows(rows, 'saber-conocer', 'table1', new Set(ids))?.n).toBe(1);
    expect(currentId(r)).toBe(r.ids[0]);
  });

  it('all cells of the 24 lessons are asked, none of them counts in the lesson bar', () => {
    for (const topic of A2_TOPICS) {
      const p = practiceFor('es', topic)!;
      const all = p.a2!.tables.flatMap((t) => t.cells.map((c) => c.id));
      const rows = [rightRow(topic, 'table1', new Set(), all)];
      expect(lessonPracticePercent(p, {})).toBe(0);
      expect(exerciseShare(p.exercises[0].items, new Set(all))).toBe(0);
      expect(rows).toHaveLength(1);
    }
  });
});
