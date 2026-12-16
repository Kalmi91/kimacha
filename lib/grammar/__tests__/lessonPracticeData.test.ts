// The data of the "Preterite or imperfect?" practice (data/grammar/practice/es/indefinido-imperfecto.json) and its loader.

import { getGrammarTopicIds } from '@/lib/games/content';
import {
  clozeAnswerRight,
  EXERCISE_IDS,
  exerciseOf,
  fromEsAccept,
  orderAnswerRight,
  practiceFor,
  PRACTICE_TOPIC,
  transAnswerRight,
  transformAnswerRight,
  type ChoiceItem,
  type ClozePracticeItem,
  type ExerciseId,
  type LessonPractice,
  type MatchItem,
  type OrderItem,
  type PText,
  type PickItem,
  type TransItem,
  type TransformPracticeItem,
  type WhyPracticeItem,
} from '../lessonPractice';
import { A2_TOPICS } from '../a2Practice';
import { lessonFor } from '../syllabus';

const p = practiceFor('es', PRACTICE_TOPIC) as LessonPractice;
const items = <K extends ExerciseId>(id: K) => exerciseOf(p, id).items;
const lesson = lessonFor('es', PRACTICE_TOPIC)!;
const lessonIds = new Set(lesson.items.map((i) => (i as { id: string }).id));

const COUNTS: Record<ExerciseId, number> = { pick: 32, choice: 31, match: 26, why: 12, order: 14, trans: 34, opencloze: 12, transform: 50 };
const filled = (t: PText | undefined) => !!t && t.en.trim().length > 0;

describe('practiceFor', () => {
  it('is there for the Spanish lesson only', () => {
    expect(p).not.toBeNull();
    expect(p.topic).toBe(PRACTICE_TOPIC);
  });

  it('is null for every other lesson and every other course', () => {
    for (const id of getGrammarTopicIds('es')) if (id !== PRACTICE_TOPIC && !A2_TOPICS.includes(id)) expect(practiceFor('es', id)).toBeNull();
    for (const lang of ['en', 'hu', 'de']) expect(practiceFor(lang, PRACTICE_TOPIC)).toBeNull();
    expect(practiceFor('es', 'no-such-lesson')).toBeNull();
  });

  it('has the 8 exercises in the order of the lesson page, with the counts of the draft', () => {
    expect(p.exercises.map((e) => e.id)).toEqual([...EXERCISE_IDS]);
    expect(EXERCISE_IDS).toEqual(['pick', 'choice', 'match', 'why', 'order', 'trans', 'opencloze', 'transform']);
    for (const id of EXERCISE_IDS) expect(items(id)).toHaveLength(COUNTS[id]);
    expect(p.exercises.map((e) => e.title.en)).toEqual([
      'Preterite or imperfect?', 'Sentences', 'Matching', 'Why?', 'Word order', 'Translate', 'Fill the text', 'Sentence rewrite',
    ]);
  });

  it('has no word bank, no Find and fix and nothing else the draft does not show', () => {
    expect(p.exercises.map((e) => e.id)).not.toContain('bank');
    expect(p.exercises.map((e) => e.id)).not.toContain('fix');
  });
});

describe('item ids and sentences', () => {
  it('ids are unique in an exercise and are `<kind>-<n>` or an id of the lesson itself', () => {
    for (const e of p.exercises) {
      const ids = e.items.map((i) => i.id);
      expect(new Set(ids).size).toBe(ids.length);
      for (const id of ids) expect(id.startsWith(`${e.id}-`) || lessonIds.has(id)).toBe(true);
    }
  });

  it('the lesson`s own items are the lesson`s items of the same kind', () => {
    const own = (id: ExerciseId) => items(id).filter((i) => lessonIds.has(i.id));
    expect(own('choice')).toHaveLength(12);
    expect(own('why')).toHaveLength(12);
    expect(own('opencloze')).toHaveLength(12);
    for (const id of ['pick', 'match', 'order', 'trans', 'transform'] as const) expect(own(id)).toHaveLength(0);
    for (const c of own('choice') as ChoiceItem[]) {
      const l = lesson.items.find((i) => (i as { id: string }).id === c.id) as { sentence: string; options: string[]; correct: number };
      expect([c.sentence, c.options, c.correct]).toEqual([l.sentence, l.options, l.correct]);
    }
  });

  it('no sentence is used twice in an exercise', () => {
    const key: Record<ExerciseId, (i: never) => string> = {
      pick: (i: PickItem) => ('rule' in i ? i.rule.en : i.sentence) as string,
      choice: (i: ChoiceItem) => i.sentence,
      match: (i: MatchItem) => `${i.tr.en} | ${i.sentence}`,
      why: (i: WhyPracticeItem) => i.sentence,
      order: (i: OrderItem) => i.tr.en,
      trans: (i: TransItem) => (i.dir === 'toEs' ? i.prompt.en : i.sentence),
      opencloze: (i: ClozePracticeItem) => i.text,
      // the same present sentence is rewritten once into each tense
      transform: (i: TransformPracticeItem) => `${i.sentence} -> ${i.tense}`,
    } as never;
    for (const e of p.exercises) {
      const keys = (e.items as never[]).map((i) => key[e.id](i));
      expect(keys.filter((k, n) => keys.indexOf(k) !== n)).toEqual([]);
    }
  });

  it('every text has its English', () => {
    const texts: (PText | undefined)[] = [];
    for (const i of items('pick')) texts.push('rule' in i ? i.rule : i.tr, 'why' in i ? i.why : undefined);
    for (const i of items('choice')) texts.push(i.why, i.tr);
    for (const i of items('match')) texts.push(i.tr, i.why, ...i.wrong);
    for (const i of items('why')) texts.push(i.tr, ...i.options.map((o) => o.text));
    for (const i of items('order')) texts.push(i.tr);
    for (const i of items('trans')) texts.push(i.why, i.dir === 'toEs' ? i.prompt : i.model);
    for (const i of items('opencloze')) texts.push(i.why);
    for (const i of items('transform')) texts.push(i.tr);
    for (const t of texts) if (t) expect(filled(t)).toBe(true);
    expect(texts.length).toBeGreaterThan(200);
  });
});

describe('the right answer is always there', () => {
  it('pick: a tense of 0 or 1, a gap and a marked signal in the sentence variant', () => {
    for (const i of items('pick')) {
      expect([0, 1]).toContain(i.tense);
      if (!('rule' in i)) {
        expect(i.sentence).toContain('___');
        expect(i.sentence).toMatch(/\*.+\*/);
        expect(i.form.length).toBeGreaterThan(0);
      } else expect(i.example.length).toBeGreaterThan(0);
    }
    expect(items('pick').filter((i) => 'rule' in i)).toHaveLength(10);
  });

  it('choice: the right option is one of the distinct options and fits the gap', () => {
    for (const i of items('choice')) {
      expect(new Set(i.options).size).toBe(i.options.length);
      expect(i.options.length).toBeGreaterThanOrEqual(3);
      expect(Number.isInteger(i.correct) && i.correct >= 0 && i.correct < i.options.length).toBe(true);
      expect(i.sentence).toContain('___');
    }
  });

  it('match: the first of the four forms is the right one and the forms differ', () => {
    for (const i of items('match')) {
      expect(i.options).toHaveLength(4);
      expect(new Set(i.options).size).toBe(4);
      expect(i.sentence).toContain('___');
      expect([0, 1]).toContain(i.tense);
    }
  });

  it('why: exactly one option is right, at `correct`', () => {
    for (const i of items('why')) {
      expect(i.options).toHaveLength(3);
      expect(i.options.map((o, n) => (o.wrong ? -1 : n)).filter((n) => n >= 0)).toEqual([i.correct]);
      expect(i.sentence).toContain(i.target);
    }
  });
});

describe('every wrong option has its reason', () => {
  it('match: one reason per wrong form', () => {
    for (const i of items('match')) {
      expect(i.wrong).toHaveLength(i.options.length - 1);
      for (const w of i.wrong) expect(filled(w)).toBe(true);
    }
  });

  it('why: every wrong option has one', () => {
    for (const i of items('why')) i.options.forEach((o, n) => n !== i.correct && expect(filled(o.wrong)).toBe(true));
  });

  it('choice: every wrong option of the lesson`s own items has one (the 19 new items have only the general reason)', () => {
    const own = items('choice').filter((i) => !i.isNew);
    expect(own).toHaveLength(12);
    for (const i of own) {
      i.options.forEach((o, n) => n !== i.correct && expect(filled(i.wrong[o])).toBe(true));
    }
    const fresh = items('choice').filter((i) => i.isNew);
    expect(fresh).toHaveLength(19);
    for (const i of fresh) expect(filled(i.why)).toBe(true);
  });
});

describe('word order and fill the text', () => {
  it('every order item can be built from its tiles and every right order is accepted', () => {
    for (const i of items('order')) {
      const model = [...i.accept[0]].sort();
      expect(model.length).toBeGreaterThanOrEqual(2);
      expect(i.extra.length).toBeGreaterThanOrEqual(3);
      const tiles = [...i.accept[0], ...i.extra];
      for (const a of i.accept) {
        expect([...a].sort()).toEqual(model);
        expect(orderAnswerRight(i, a)).toBe(true);
        const pool = [...tiles];
        for (const w of a) expect(pool.splice(pool.indexOf(w), 1)).toEqual([w]);
      }
      expect(orderAnswerRight(i, [i.extra[0]])).toBe(false);
      expect(orderAnswerRight(i, i.accept[0].slice(0, -1))).toBe(false);
    }
  });

  it('the cloze gaps match the answers', () => {
    for (const i of items('opencloze')) {
      expect(i.text.split('___').length - 1).toBe(i.answers.length);
      for (const a of i.answers) expect(a.length > 0 && a.every((w) => w.trim().length > 0)).toBe(true);
      expect(clozeAnswerRight(i, i.answers.map((a) => a[0]), false)).toBe(true);
      expect(clozeAnswerRight(i, i.answers.map((a, n) => (n === 0 ? '' : a[0])), false)).toBe(false);
    }
  });
});

describe('typed answers', () => {
  it('transform: the sentence differs from the answer, the answer is accepted and the source sentence is not', () => {
    for (const i of items('transform')) {
      expect(i.sentence).not.toBe(i.accept[0]);
      expect([0, 1]).toContain(i.tense);
      expect(i.sentence.toLowerCase()).toContain(i.from.toLowerCase());
      expect(i.accept[0].toLowerCase()).toContain(i.to.toLowerCase());
      for (const a of i.accept) expect(transformAnswerRight(i, a, false)).toBe(true);
      expect(transformAnswerRight(i, i.sentence, false)).toBe(false);
      expect(transformAnswerRight(i, '', false)).toBe(false);
    }
  });

  it('accents: forgiven by default, required with the strict setting', () => {
    const t = items('transform').find((i) => /[áéíóú]/.test(i.accept[0]))!;
    const bare = t.accept[0].normalize('NFD').replace(/[̀-ͯ]/g, '');
    expect(transformAnswerRight(t, bare, false)).toBe(true);
    expect(transformAnswerRight(t, bare, true)).toBe(false);
    expect(transformAnswerRight(t, t.accept[0], true)).toBe(true);
  });

  it('translate: every accepted answer is accepted, the prompt is not, both directions', () => {
    const toEs = items('trans').filter((i) => i.dir === 'toEs');
    const fromEs = items('trans').filter((i) => i.dir === 'fromEs');
    expect(toEs.length + fromEs.length).toBe(34);
    expect(toEs.length).toBe(22);
    for (const i of toEs) {
      expect(i.accept[0]).toBe(i.model.replace(/\*/g, ''));
      for (const a of i.accept) expect(transAnswerRight(i, a, 'en', false)).toBe(true);
      expect(transAnswerRight(i, i.prompt.en, 'en', false)).toBe(false);
    }
    for (const i of fromEs) {
      expect(i.accept.en[0]).toBe(i.model.en);
      for (const a of i.accept.en) expect(transAnswerRight(i, a, 'en', false)).toBe(true);
      expect(transAnswerRight(i, i.sentence.replace(/\*/g, ''), 'en', false)).toBe(false);
    }
  });

  it('a learner language without its own list falls back to the English one, one with a list uses it', () => {
    const raw = items('trans').find((x) => x.dir === 'fromEs')!;
    if (raw.dir !== 'fromEs') throw new Error('not fromEs');
    const i = { ...raw, accept: { en: raw.accept.en } };
    expect(fromEsAccept(i, 'hu')).toEqual(i.accept.en);
    const withHu = { ...i, accept: { ...i.accept, hu: ['magyar válasz'] } };
    expect(fromEsAccept(withHu, 'hu')).toEqual(['magyar válasz']);
    expect(transAnswerRight(withHu, 'magyar valasz', 'hu', false)).toBe(true);
    expect(transAnswerRight(withHu, i.accept.en[0], 'hu', false)).toBe(false);
    expect(fromEsAccept(withHu, 'de')).toEqual(i.accept.en);
  });
});

describe('the lesson page', () => {
  it('has the rules, the words of both tenses, the changes of meaning', () => {
    expect(p.page.rules.map((r) => [r.tense, r.points.length])).toEqual([[0, 3], [1, 3]]);
    expect(p.page.words.map((w) => w.words.length)).toEqual([15, 13]);
    expect(p.page.change).toHaveLength(9);
    for (const w of p.page.words.flatMap((x) => x.words)) expect(w.example).toMatch(/\*.+\*/);
    expect(p.page.example.parts.filter((x) => x.tense !== undefined).map((x) => x.text)).toEqual(['Llovía', 'salí']);
  });
});
