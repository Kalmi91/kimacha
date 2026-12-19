// The logic of the "Preterite or imperfect?" practice: rounds, scores, progress, stored rows.

import {
  answerRound,
  currentId,
  drawRound,
  EXERCISE_IDS,
  exerciseOf,
  exerciseShare,
  legacyRowsAtRoundEnd,
  missedFromRows,
  missedRow,
  xpItemId,
  lessonPracticePercent,
  practiceFor,
  PRACTICE_TOPIC,
  progressFromRows,
  ROUND_SIZE,
  rightFromRows,
  rightKey,
  rightRow,
  roundFinished,
  roundFromRows,
  roundKey,
  roundRow,
  roundScore,
  shuffledIndexes,
  type ExerciseId,
  type LessonPractice,
  type PracticeRound,
  type PracticeRow,
} from '../lessonPractice';
import { kindBestKey, kindProgressFromRows, kindRunKey, lessonScoresByTopic, lessonPercentsByTopic } from '../lessonScore';
import { doneGrammarTopicProgress, lessonFor, scoredKinds } from '../syllabus';
import { lessonTestPassedTopics } from '../lessonTest';
import { withTopicAliases } from '../topicAlias';

const p = practiceFor('es', PRACTICE_TOPIC) as LessonPractice;
const ids = (e: ExerciseId) => exerciseOf(p, e).items.map((i) => i.id);
const validIds = (e: ExerciseId) => new Set(ids(e));

/** Plays a whole round; `wrongAt` = positions in the queue answered wrong the first time they are asked. */
function play(r0: PracticeRound, wrongFirst: (id: string) => boolean): PracticeRound {
  let r = r0;
  const missed = new Set<string>();
  for (let guard = 0; guard < 200 && !roundFinished(r); guard++) {
    const id = currentId(r)!;
    const wrong = wrongFirst(id) && !missed.has(id);
    if (wrong) missed.add(id);
    r = answerRound(r, !wrong, { prompt: id, given: 'x', correct: 'y' });
  }
  return r;
}

describe('round sizes and the draw', () => {
  it('is 10 items, and 5 for Matching and Sentence rewrite', () => {
    expect(ROUND_SIZE).toEqual({ pick: 10, choice: 10, match: 5, why: 10, order: 10, trans: 10, opencloze: 10, transform: 5 });
    for (const e of EXERCISE_IDS) {
      const r = drawRound(e, ids(e), new Set(), 7);
      expect(r.size).toBe(Math.min(ROUND_SIZE[e], ids(e).length));
      expect(r.ids).toHaveLength(r.size);
      expect(new Set(r.ids).size).toBe(r.size);
      for (const id of r.ids) expect(ids(e)).toContain(id);
    }
  });

  it('is smaller than the round size when the exercise has fewer items', () => {
    expect(drawRound('pick', ['a', 'b', 'c'], new Set(), 1).size).toBe(3);
  });

  it('takes the unseen items first, the seen ones only to fill up', () => {
    const all = ids('pick');
    const right = new Set(all.slice(0, 22)); // 10 unseen left
    expect(new Set(drawRound('pick', all, right, 3).ids)).toEqual(new Set(all.slice(22)));
    const nearlyAll = new Set(all.slice(3)); // 3 unseen left
    const r = drawRound('pick', all, nearlyAll, 3);
    expect(all.slice(0, 3).every((id) => r.ids.includes(id))).toBe(true);
    expect(r.ids.filter((id) => nearlyAll.has(id))).toHaveLength(7);
    for (const id of drawRound('match', ids('match'), new Set(ids('match').slice(0, 20)), 9).ids) expect(ids('match').slice(20)).toContain(id);
  });

  it('is the same for the same seed, and random among the unseen for another one', () => {
    const all = ids('choice');
    expect(drawRound('choice', all, new Set(), 5)).toEqual(drawRound('choice', all, new Set(), 5));
    const draws = new Set([1, 2, 3, 4, 5, 6].map((s) => drawRound('choice', all, new Set(), s).ids.join()));
    expect(draws.size).toBeGreaterThan(1);
  });

  it('options are shown in a seeded order that keeps every index once', () => {
    expect([...shuffledIndexes(4, 11)].sort()).toEqual([0, 1, 2, 3]);
    expect(shuffledIndexes(4, 11)).toEqual(shuffledIndexes(4, 11));
  });
});

describe('a wrong item is lost in its round', () => {
  const start = () => drawRound('pick', ids('pick'), new Set(), 21);

  it('is not queued again, is marked a miss, and does not count', () => {
    let r = start();
    const first = currentId(r)!;
    expect(r.bad.includes(currentId(r)!)).toBe(false);
    r = answerRound(r, false, { prompt: 'p', given: 'g', correct: 'c' });
    expect(r.ids).toHaveLength(10);
    expect([r.ok, r.bad, r.misses]).toEqual([0, [first], [{ prompt: 'p', given: 'g', correct: 'c' }]]);
    expect(roundFinished(r)).toBe(false);
    for (let i = 0; i < 8; i++) r = answerRound(r, true);
    expect(roundFinished(r)).toBe(false);
    r = answerRound(r, true);
    expect(roundFinished(r)).toBe(true);
    expect(r.ok).toBe(9);
    expect(currentId(r)).toBeNull();
    expect(answerRound(r, true)).toBe(r);
  });

  it('scores the items right at the first try', () => {
    const all = play(start(), () => false);
    expect(roundScore(all)).toEqual({ correct: 10, total: 10 });
    const some = play(start(), (id) => ids('pick').indexOf(id) % 3 === 0);
    const wrongCount = some.bad.length;
    expect(wrongCount).toBeGreaterThan(0);
    expect(roundScore(some)).toEqual({ correct: 10 - wrongCount, total: 10 });
    expect(some.ok).toBe(10 - wrongCount);
    expect(some.misses).toHaveLength(wrongCount);
  });

  it('every exercise can be played to the end', () => {
    for (const e of EXERCISE_IDS) {
      const r = play(drawRound(e, ids(e), new Set(), 4), (id) => id.endsWith('1'));
      expect(roundFinished(r)).toBe(true);
      expect(roundScore(r).total).toBe(r.size);
    }
  });
});

describe('progress', () => {
  it('counts the different items answered right, capped at all, unknown ids ignored', () => {
    const items = exerciseOf(p, 'pick').items;
    expect(exerciseShare(items, new Set())).toBe(0);
    expect(exerciseShare(items, new Set(ids('pick').slice(0, 16)))).toBe(0.5);
    expect(exerciseShare(items, new Set([...ids('pick'), 'other', 'pick-999']))).toBe(1);
    expect(exerciseShare([], new Set(['a']))).toBe(0);
  });

  it('the lesson bar is the average of the 8 shares, rounded down, 100 reachable', () => {
    expect(lessonPracticePercent(p, {})).toBe(0);
    expect(lessonPracticePercent(p, { pick: new Set(ids('pick')) })).toBe(12); // 100 / 8 = 12.5
    const everything = Object.fromEntries(EXERCISE_IDS.map((e) => [e, new Set(ids(e))]));
    expect(lessonPracticePercent(p, everything)).toBe(100);
    const allButOne = { ...everything, match: new Set(ids('match').slice(1)) };
    expect(lessonPracticePercent(p, allButOne)).toBe(99);
  });

  it('never goes down: answering more right only adds, a row never shrinks', () => {
    let right = new Set<string>();
    let row: PracticeRow = rightRow(p.topic, 'choice', right, []);
    let last = 0;
    for (const id of ids('choice')) {
      row = rightRow(p.topic, 'choice', right, [id]);
      right = rightFromRows([row], p.topic, 'choice', validIds('choice'));
      const pct = lessonPracticePercent(p, { choice: right });
      expect(pct).toBeGreaterThanOrEqual(last);
      last = pct;
    }
    expect(right.size).toBe(31);
    const again = rightRow(p.topic, 'choice', right, ['choice-30']); // an answered item again, or a wrong round: nothing is removed
    expect((again.data as { right: string[] }).right).toHaveLength(31);
    expect(rightRow(p.topic, 'choice', right, []).data).toEqual(again.data);
  });
});

describe('stored rows', () => {
  it('the keys are `${topic}:practice:${exercise}` and `…:round`', () => {
    expect(rightKey('t', 'pick')).toBe('t:practice:pick');
    expect(roundKey('t', 'pick')).toBe('t:practice:pick:round');
  });

  it('the right items round trip, unknown ids are dropped', () => {
    const row = rightRow(p.topic, 'match', new Set(), ['match-3', 'match-1']);
    expect(row.state).toBe('practice');
    expect(rightFromRows([row], p.topic, 'match', validIds('match'))).toEqual(new Set(['match-1', 'match-3']));
    const gone = { ...row, data: { v: 1, right: ['match-1', 'match-gone'] } };
    expect(rightFromRows([gone], p.topic, 'match', validIds('match'))).toEqual(new Set(['match-1']));
    expect(progressFromRows([row], p).match.size).toBe(2);
    expect(progressFromRows([row], p).pick.size).toBe(0);
  });

  it('a round round trips and resumes where it stopped', () => {
    let r = drawRound('transform', ids('transform'), new Set(), 8);
    r = answerRound(r, false, { prompt: 'a', given: null, correct: 'b' });
    r = answerRound(r, true);
    const rows = [roundRow(p.topic, 'transform', r)];
    expect(rows[0].state).toBe('round');
    const back = roundFromRows(JSON.parse(JSON.stringify(rows)), p.topic, 'transform', validIds('transform'));
    expect(back).toEqual(r);
    expect(currentId(back!)).toBe(currentId(r));
    expect(roundFromRows([roundRow(p.topic, 'transform', null)], p.topic, 'transform', validIds('transform'))).toBeNull();
  });

  it('broken, old, finished or foreign rows are ignored', () => {
    const v = validIds('pick');
    const good = drawRound('pick', ids('pick'), new Set(), 2);
    const row = (data: unknown): PracticeRow[] => [{ itemId: roundKey(p.topic, 'pick'), state: 'round', data }];
    const bad: unknown[] = [
      undefined, null, 'x', 5, [], {}, { v: 2, ...good }, { ...good }, // no version
      { v: 1, ...good, seed: 'a' }, { v: 1, ...good, size: 0 }, { v: 1, ...good, size: 11 }, { v: 1, ...good, ids: 'a' },
      { v: 1, ...good, ids: [...good.ids, 'pick-unknown'] }, { v: 1, ...good, ids: [3] }, { v: 1, ...good, n: 10 }, { v: 1, ...good, n: -1 },
      { v: 1, ...good, ok: 10 }, { v: 1, ...good, bad: ['pick-none'] }, { v: 1, ...good, misses: [{ prompt: 1 }] }, { v: 1, ...good, misses: 'x' },
    ];
    for (const d of bad) expect(roundFromRows(row(d), p.topic, 'pick', v)).toBeNull();
    expect(roundFromRows(row({ v: 1, ...good }), p.topic, 'pick', v)).toEqual(good);
    expect(roundFromRows([{ itemId: roundKey(p.topic, 'pick'), state: 'run', data: { v: 1, ...good } }], p.topic, 'pick', v)).toBeNull();
    expect(roundFromRows([{ itemId: roundKey(p.topic, 'choice'), state: 'round', data: { v: 1, ...good } }], p.topic, 'pick', v)).toBeNull();
    const rr = (data: unknown): PracticeRow[] => [{ itemId: rightKey(p.topic, 'pick'), state: 'practice', data }];
    for (const d of [undefined, null, 'x', 7, [], { right: ['pick-1'] }, { v: 1 }, { v: 1, right: 'pick-1' }, { v: 1, right: [1] }, { v: 0, right: ['pick-1'] }]) {
      expect(rightFromRows(rr(d), p.topic, 'pick', v).size).toBe(0);
    }
    expect(rightFromRows([{ itemId: rightKey(p.topic, 'pick'), state: 'done', data: { v: 1, right: ['pick-1'] } }], p.topic, 'pick', v).size).toBe(0);
  });

  it('an old abandoned `:run` row of a kind is not loaded into the new round', () => {
    const oldRun = { seed: 1, ids: ['ii2-01'], index: 0, correct: 0, total: 10 };
    const rows: PracticeRow[] = [{ itemId: kindRunKey(p.topic, 'choice'), state: 'run', data: oldRun }];
    expect(roundFromRows(rows, p.topic, 'choice', validIds('choice'))).toBeNull();
    expect(rightFromRows(rows, p.topic, 'choice', validIds('choice')).size).toBe(0);
  });
});

describe('the old state keeps working', () => {
  const rowsFor = (topic: string): PracticeRow[] => [
    { itemId: `${topic}:choice:best`, state: 'best', data: { correct: 6, total: 10 } },
    { itemId: `${topic}:why:best`, state: 'best', data: { correct: 9, total: 10 } },
    { itemId: `${topic}:why`, state: 'done', data: { correct: 9, total: 10 } },
    { itemId: `${topic}:choice:run`, state: 'run', data: { seed: 1, ids: ['ii2-01'], index: 1, correct: 1, total: 10 } },
    { itemId: `${topic}:lessontest`, state: 'result', data: { passed: true, correct: 8, total: 10 } },
    { itemId: `${topic}:transform:seen`, state: 'seen', data: { 'ii-tr-01': 2 } },
    { itemId: `${topic}:answered`, state: 'count', data: 20 },
    { itemId: `${topic}:correct`, state: 'count', data: 15 },
  ];
  const newRows = (): PracticeRow[] => {
    const rows: PracticeRow[] = [];
    for (const e of EXERCISE_IDS) {
      rows.push(rightRow(p.topic, e, new Set(), ids(e).slice(0, 5)));
      rows.push(roundRow(p.topic, e, drawRound(e, ids(e), new Set(), 3)));
    }
    return rows;
  };
  const lesson = lessonFor('es', PRACTICE_TOPIC)!;
  const kindsOf = (t: string) => (t === PRACTICE_TOPIC ? scoredKinds(lesson) : []);

  it('the new rows change nothing in the existing readers', () => {
    const before = rowsFor(p.topic);
    const after = [...before, ...newRows()];
    expect(lessonScoresByTopic(after, kindsOf)).toEqual(lessonScoresByTopic(before, kindsOf));
    expect(lessonScoresByTopic(after, kindsOf).get(p.topic)).toBeDefined();
    expect(doneGrammarTopicProgress('es', after)).toEqual(doneGrammarTopicProgress('es', before));
    expect(lessonPercentsByTopic(after)).toEqual(lessonPercentsByTopic(before));
    expect(lessonTestPassedTopics(after)).toEqual(lessonTestPassedTopics(before));
    expect(withTopicAliases(after).filter((r) => r.itemId.includes(':practice:'))).toHaveLength(16);
    for (const k of scoredKinds(lesson)) {
      expect(kindProgressFromRows(after, p.topic, k)).toEqual(kindProgressFromRows(before, p.topic, k));
    }
  });

  it('writes the best and the done rows of the old kinds at the end of a round, and none for the new kinds', () => {
    expect(legacyRowsAtRoundEnd([], p.topic, 'pick', 10, 10)).toEqual([]);
    expect(xpItemId(p.topic, 'pick', 'pick-1')).toBe(`${p.topic}:pick-1`);
    expect(xpItemId(p.topic, 'trans', 'trans-1')).toBe(`${p.topic}:trans-1`);
    expect(xpItemId(p.topic, 'match', 'match-1')).toBe(`${p.topic}:match-1`);
    // the items the lesson already had keep their ids
    expect(xpItemId(p.topic, 'choice', 'ii2-01')).toBe('ii2-01');
    expect(xpItemId(p.topic, 'opencloze', 'ii2-cloze-01')).toBe('ii2-cloze-01');
    expect(legacyRowsAtRoundEnd([], p.topic, 'trans', 10, 10)).toEqual([]);
    expect(legacyRowsAtRoundEnd([], p.topic, 'choice', 9, 10)).toEqual([
      { itemId: kindBestKey(p.topic, 'choice'), state: 'best', data: { correct: 9, total: 10 } },
      { itemId: `${p.topic}:choice`, state: 'done', data: { correct: 9, total: 10 } },
      { itemId: kindRunKey(p.topic, 'choice'), state: 'run', data: null },
    ]);
    // 79% is not done, 80% is
    expect(legacyRowsAtRoundEnd([], p.topic, 'match', 3, 5).map((r) => r.state)).toEqual(['best', 'run']);
    expect(legacyRowsAtRoundEnd([], p.topic, 'match', 4, 5).map((r) => r.state)).toEqual(['best', 'done', 'run']);
    for (const e of ['choice', 'match', 'why', 'order', 'opencloze', 'transform'] as const) {
      expect(legacyRowsAtRoundEnd([], p.topic, e, 10, 10)[0].itemId).toBe(`${p.topic}:${e}:best`);
    }
  });

  it('a weaker round does not lower the best, a better one replaces it', () => {
    const rows = rowsFor(p.topic);
    expect(legacyRowsAtRoundEnd(rows, p.topic, 'choice', 4, 10)[0].data).toEqual({ correct: 6, total: 10 });
    expect(legacyRowsAtRoundEnd(rows, p.topic, 'choice', 8, 10)[0].data).toEqual({ correct: 8, total: 10 });
    const done = doneGrammarTopicProgress('es', [...rows, ...legacyRowsAtRoundEnd(rows, p.topic, 'choice', 8, 10)]);
    const old = doneGrammarTopicProgress('es', rows);
    expect(done.get(p.topic)).toBeUndefined(); // the other kinds are still open: one round does not finish the lesson
    expect(old.get(p.topic)).toBeUndefined();
  });
});

describe('a miss is lost in its round and comes back in the next one', () => {
  const TOPIC = PRACTICE_TOPIC;
  const all = ids('pick');
  const start = () => drawRound('pick', all, new Set(), 21);

  it('a wrong item is asked once', () => {
    let r = start();
    const first = currentId(r)!;
    const asked: string[] = [];
    for (let guard = 0; guard < 50 && !roundFinished(r); guard++) {
      asked.push(currentId(r)!);
      r = answerRound(r, asked.length > 1, { prompt: 'p', given: 'g', correct: 'c' });
    }
    expect(asked).toHaveLength(10);
    expect(asked.filter((id) => id === first)).toHaveLength(1);
    expect(roundScore(r)).toEqual({ correct: 9, total: 10 });
    expect(r.ok).toBe(9);
  });

  it('the next draw takes the missed items first and marks them again', () => {
    const missed = [all[3], all[7], all[20]];
    const r = drawRound('pick', all, new Set(all.slice(0, 31)), 22, [...missed, all[3], 'nope']);
    for (const id of missed) expect(r.ids).toContain(id);
    expect(r.size).toBe(10);
    expect(new Set(r.ids).size).toBe(10);
    expect([...(r.again ?? [])].sort()).toEqual([...missed].sort());
    const none = drawRound('pick', all, new Set(), 22, []);
    expect('again' in none).toBe(false);
    expect('again' in drawRound('pick', all, new Set(), 22)).toBe(false);
    expect('again' in drawRound('pick', all, new Set(), 22, ['nope'])).toBe(false);
  });

  it('the missed row round trips, a missing or broken one gives none', () => {
    const [a, b] = all;
    expect(missedFromRows([missedRow(TOPIC, 'pick', [a, b, 'nope'])], TOPIC, 'pick', validIds('pick'))).toEqual([a, b]);
    expect(missedFromRows([], TOPIC, 'pick', validIds('pick'))).toEqual([]);
    const broken: PracticeRow = { ...missedRow(TOPIC, 'pick', [a]), data: { v: 1, ids: 'x' } };
    expect(missedFromRows([broken], TOPIC, 'pick', validIds('pick'))).toEqual([]);
    expect(missedFromRows([{ ...broken, data: null }], TOPIC, 'pick', validIds('pick'))).toEqual([]);
  });

  it('a stored round keeps `again`, and an unknown `again` id breaks it', () => {
    const r = { ...start(), again: [start().ids[0]] };
    const rows = (x: unknown): PracticeRow[] => [{ ...roundRow(TOPIC, 'pick', r), data: { v: 1, ...(x as object) } }];
    expect(roundFromRows(rows(r), TOPIC, 'pick', validIds('pick'))?.again).toEqual(r.again);
    expect(roundFromRows(rows({ ...r, again: ['nope'] }), TOPIC, 'pick', validIds('pick'))).toBeNull();
    const { again: _again, ...old } = r;
    expect(roundFromRows(rows(old), TOPIC, 'pick', validIds('pick'))).toEqual(old);
  });
});
