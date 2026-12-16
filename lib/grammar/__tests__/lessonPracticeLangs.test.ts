// The texts of the "Preterite or imperfect?" practice in the four content languages (en, es, hu, de).

import { fromEsAccept, transAnswerRight, type TransFromEsItem } from '../lessonPractice';

// eslint-disable-next-line @typescript-eslint/no-require-imports
const FILE = require('@/data/grammar/practice/es/indefinido-imperfecto.json') as {
  page: unknown;
  exercises: { id: string; items?: { own?: boolean }[] }[];
};

type Leaf = { path: string; text: Record<string, unknown> };

/** Every `{ en: string, ... }` text object of the file, without the items that take their texts from the lesson (`own`). */
function textLeaves(v: unknown, path: string, out: Leaf[]): Leaf[] {
  if (Array.isArray(v)) v.forEach((x, i) => textLeaves(x, `${path}[${i}]`, out));
  else if (v && typeof v === 'object') {
    const o = v as Record<string, unknown>;
    if (o.own === true) return out;
    if (typeof o.en === 'string') out.push({ path, text: o });
    else for (const [k, x] of Object.entries(o)) textLeaves(x, path ? `${path}.${k}` : k, out);
  }
  return out;
}

const leaves = textLeaves(FILE, '', []);
const LANGS = ['en', 'es', 'hu', 'de'] as const;
const EM_DASH = String.fromCharCode(8212);
// texts that are the same in a language on purpose (a name, a Spanish word)
const SAME_AS_EN = new Set<string>([]);
// Spanish sentences the learner reads or types, and the two lesson titles that are the lesson's own: they follow the
// lesson's Spanish punctuation, the explanatory texts do not use inverted marks
const SPANISH_SENTENCE = /\.(tr|prompt|model)$/;
const LESSON_TITLE = /^(page\.title|exercises\[0\]\.title)$/;
const TENSE_NAME = /\((?:the )?(?:pret[eé]rit[oe]?|imperfect[oe]?|imperfekt|indefinido|past|passé|perfekt)[^)]*\)/i;
const fromEs = (FILE.exercises.find((e) => e.id === 'trans')!.items as unknown as (TransFromEsItem & { dir: string })[]).filter(
  (i) => i.dir === 'fromEs',
);

describe('the practice texts', () => {
  it('has the texts to check', () => {
    expect(leaves.length).toBeGreaterThan(450);
    expect(fromEs).toHaveLength(12);
  });

  it('every user-facing text has en, es, hu and de', () => {
    for (const { path, text } of leaves)
      for (const l of LANGS) expect([path, l, typeof text[l] === 'string' && (text[l] as string).trim().length > 0]).toEqual([path, l, true]);
  });

  it('the hu and de texts are not the English ones, and the es explanations are not either', () => {
    const same: string[] = [];
    for (const { path, text } of leaves) {
      if (SPANISH_SENTENCE.test(path) || /\.gloss$/.test(path)) continue;
      for (const l of ['es', 'hu', 'de'] as const) if (text[l] === text.en && !SAME_AS_EN.has(`${path}:${l}`)) same.push(`${path}:${l}`);
    }
    expect(same).toEqual([]);
  });

  it('the marked words of the English text are marked in every language, and nothing else is', () => {
    for (const { path, text } of leaves) {
      const n = (s: unknown) => String(s).split('*').length - 1;
      for (const l of ['es', 'hu', 'de'] as const) expect([path, l, n(text[l])]).toEqual([path, l, n(text.en)]);
    }
  });

  it('no em dash anywhere, and no inverted marks in the Spanish explanations', () => {
    expect(JSON.stringify(FILE)).not.toContain(EM_DASH);
    for (const { path, text } of leaves) {
      if (SPANISH_SENTENCE.test(path) || LESSON_TITLE.test(path)) continue;
      expect([path, /[¿¡]/.test(String(text.es))]).toEqual([path, false]);
    }
  });

  it('no tense name in brackets in a sentence the learner has to translate', () => {
    for (const { path, text } of leaves) {
      if (!/\.(tr|prompt|model)$/.test(path)) continue;
      for (const l of LANGS) expect([path, l, TENSE_NAME.test(String(text[l]))]).toEqual([path, l, false]);
    }
  });
});

describe('the Translate items the learner types in their own language', () => {
  it('every one has an accept list in en, hu and de, as broad as the English one in its own way', () => {
    for (const i of fromEs) {
      for (const l of ['en', 'hu', 'de'] as const) {
        expect([i.id, l, Array.isArray(i.accept[l])]).toEqual([i.id, l, true]);
        expect([i.id, l, (i.accept[l] as string[]).length >= Math.min(i.accept.en.length, 4)]).toEqual([i.id, l, true]);
      }
    }
  });

  it('the shown model is accepted by the checker in its own language, with and without strict accents', () => {
    for (const i of fromEs)
      for (const l of ['en', 'hu', 'de'] as const)
        for (const strict of [false, true]) expect([i.id, l, strict, transAnswerRight(i, i.model[l] as string, l, strict)]).toEqual([i.id, l, strict, true]);
  });

  it('every listed variant is a plain written-out sentence and is accepted', () => {
    for (const i of fromEs)
      for (const l of ['en', 'hu', 'de'] as const) {
        const list = fromEsAccept(i, l);
        expect(new Set(list).size).toBe(list.length);
        for (const a of list) {
          expect([i.id, l, a, /[()[\]{}/|]/.test(a)]).toEqual([i.id, l, a, false]);
          expect([i.id, l, a, transAnswerRight(i, a, l, false)]).toEqual([i.id, l, a, true]);
        }
      }
  });

  it('the model of each language is the first entry of its list', () => {
    const norm = (s: string) => s.toLowerCase().replace(/[.!?]$/, '').replace(/\s+/g, ' ').trim();
    for (const i of fromEs) for (const l of ['en', 'hu', 'de'] as const) expect(norm(i.model[l] as string)).toBe(norm(i.accept[l]![0]));
  });
});

const exItems = (id: string) => FILE.exercises.find((e) => e.id === id)!.items as unknown as Record<string, any>[]; // eslint-disable-line @typescript-eslint/no-explicit-any
const normA = (s: string) => s.toLowerCase().replace(/[.!?]$/, '').replace(/\s+/g, ' ').trim();

describe('Spanish answers when a hu or de prompt carries a time word the English lacks', () => {
  // the Spanish way to say that time word
  const CUES: Record<number, string[]> = {
    0: ['entonces'], 5: ['antes'], 7: ['ayer'], 10: ['en ese momento'], 16: ['entonces', 'en aquella época'], 17: ['en ese momento'], 18: ['en ese momento'], 19: ['ayer'],
  };
  const HU_DE = /\b(akkor|akkoriban|éppen|tegnap|régen|damals|gerade|gestern|früher|da)\b/i;
  const EN_HAS = /\b(then|at that time|those days|just|right now|yesterday|last night|used to|before|once|always)\b/i;

  it('the table covers every toEs item whose hu or de prompt has such a word and the English has none', () => {
    const found: number[] = [];
    exItems('trans').forEach((it, n) => {
      if (it.dir === 'toEs' && (HU_DE.test(it.prompt.hu) || HU_DE.test(it.prompt.de)) && !EN_HAS.test(it.prompt.en)) found.push(n);
    });
    expect(found.filter((n) => !(n in CUES))).toEqual([]);
  });

  it('each such item accepts the Spanish answer with the time word at the start and at the end', () => {
    for (const [n, words] of Object.entries(CUES)) {
      const it = exItems('trans')[Number(n)];
      const have = new Set((it.accept as string[]).map(normA));
      const base = [...have].filter((a) => !words.some((w) => a.includes(w)));
      expect(base.length).toBeGreaterThan(0);
      for (const w of words)
        for (const b of base) {
          expect([it.id, `${w} ${b}`, have.has(`${w} ${b}`)]).toEqual([it.id, `${w} ${b}`, true]);
          expect([it.id, `${b} ${w}`, have.has(`${b} ${w}`)]).toEqual([it.id, `${b} ${w}`, true]);
        }
    }
  });
});

describe('Sentence rewrite answers', () => {
  const PRONOUN = /^¿?(yo|tú|él|ella|usted|nosotros|nosotras|vosotros|vosotras|ellos|ellas|ustedes) /i;
  it('an impersonal or noun-subject sentence takes no subject pronoun in its accepted answers', () => {
    for (const it of exItems('transform')) {
      const noPronoun = /^It /.test(it.tr.en) || /^(Mi|El|La|Los|Las|Su) /.test(it.sentence);
      if (noPronoun) expect([it.id, (it.accept as string[]).filter((a) => PRONOUN.test(a))]).toEqual([it.id, []]);
    }
  });
});
