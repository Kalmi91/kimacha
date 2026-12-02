// Regression guard (2026-12-01): the learner types the RIGHT answer of every typed grammar item, exactly as written in the
// lesson data, and the app's own checker must accept it, also with a leading and a trailing space, under both settings of
// the accent switch. A red case here is a right answer the app rejects.
//
// The lessons are read with fs at test time. The data/games/grammar-hu and grammar-de folders hold flat translation
// sidecars ({ "<en text>": "<translation>" }, lib/grammar/overlay.ts), no items, so the typed answers live only under
// data/games/grammar/<learned language>/. grammar-forms holds the form glosses (no items).
// This file is append-only (CI): add new kinds or cases as new lines at the end.
import fs from 'fs';
import path from 'path';

import { gradeSentenceAnswer, suggestedGrade } from '@/lib/pcicMatch';
import { isFixAnswerRight, gradeCloze, isBankAnswerRight, isNounAnswerRight } from '@/lib/grammar/typedKinds';
import { isFormAnswerRight, isTransformAnswerRight } from '@/lib/grammar/typedAnswer';
import { isWriteAnswerRight } from '@/lib/grammar/writeAnswer';

const ROOT = path.join(__dirname, '..', '..', '..', 'data', 'games', 'grammar');
const LANGS = ['de', 'en', 'es', 'hu'];

type Item = Record<string, any>;
type Case = { file: string; id: string; kind: string; typed: string; expected: string; strict: boolean; ok: boolean };

// each checker gets what the screen gets; `learnedLang` is the data folder (lib/games/content/<lang>.index.ts)
const checkers: Record<string, (typed: string, it: Item, lang: string, strict: boolean) => boolean> = {
  form: (t, it, lang, strict) => isFormAnswerRight(t, it as never, lang, strict),
  transform: (t, it, _l, strict) => isTransformAnswerRight(t, it as never, strict),
  write: (t, it, _l, strict) => isWriteAnswerRight(t, it as never, strict),
  dictation: (t, it, lang, strict) => suggestedGrade(gradeSentenceAnswer(t, it.es, strict, lang)) === 'good',
  fix: (t, it, _l, strict) => isFixAnswerRight(t, it as never, strict),
  bank: (t, it, _l, strict) => isBankAnswerRight(t, it as never, strict),
  noun: (t, it, _l, strict) => isNounAnswerRight(t, it as never, strict),
};

// every right string of an item as the learner can type it
function rights(it: Item): string[] {
  switch (it.kind) {
    case 'write':
    case 'dictation':
      return [it.es, ...(it.accept ?? [])];
    default:
      return [it.answer, ...(it.accept ?? [])];
  }
}

// the item kinds in the data that are answered by tapping or choosing, not by typing (no `kind` = the choice item);
// any other kind without a checker above is reported by the test below
const UNTYPED_KINDS: unknown[] = [undefined, 'match', 'why', 'spot', 'order', 'mark'];
const unknownKinds: string[] = [];

const cases: Case[] = [];
const stats: Record<string, number> = {};
let lessons = 0;

for (const lang of LANGS) {
  const dir = path.join(ROOT, lang);
  for (const name of fs.readdirSync(dir).filter((n) => n.endsWith('.json') && n !== 'syllabus.json')) {
    const lesson = JSON.parse(fs.readFileSync(path.join(dir, name), 'utf8'));
    if (!Array.isArray(lesson.items)) continue;
    lessons++;
    const file = `${lang}/${name}`;
    for (const it of lesson.items as Item[]) {
      if (it.kind === 'opencloze') {
        stats.opencloze = (stats.opencloze ?? 0) + 1;
        for (const strict of [true, false]) {
          for (const pad of [(s: string) => s, (s: string) => ` ${s} `]) {
            const typed: string[] = it.answers.map((a: string) => pad(a));
            const graded = gradeCloze(it as never, typed, strict);
            cases.push({ file, id: it.id, kind: 'opencloze', typed: typed.join(' | '), expected: it.answers.join(' | '), strict, ok: graded.every(Boolean) });
            // every accepted alternative per gap, the other gaps with the main answer
            (it.accept ?? []).forEach((alts: string[], gi: number) => {
              for (const alt of alts ?? []) {
                const t2 = it.answers.map((a: string, k: number) => pad(k === gi ? alt : a));
                cases.push({ file, id: it.id, kind: 'opencloze', typed: t2.join(' | '), expected: it.answers.join(' | '), strict, ok: gradeCloze(it as never, t2, strict).every(Boolean) });
              }
            });
          }
        }
        continue;
      }
      const check = checkers[it.kind];
      if (!check) {
        if (!UNTYPED_KINDS.includes(it.kind)) unknownKinds.push(`${file} ${it.id} kind=${String(it.kind)}`);
        continue;
      }
      stats[it.kind] = (stats[it.kind] ?? 0) + 1;
      for (const right of rights(it)) {
        for (const strict of [true, false]) {
          for (const typed of [right, ` ${right} `]) {
            cases.push({ file, id: it.id, kind: it.kind, typed, expected: right, strict, ok: check(typed, it, lang, strict) });
          }
        }
      }
    }
  }
}

describe('every typed answer in the lessons is accepted by the app checker', () => {
  it('covers lessons and typed kinds', () => {
    expect(lessons).toBeGreaterThan(100);
    expect(stats.form).toBeGreaterThan(1000);
    expect(stats.transform).toBeGreaterThan(100);
    expect(stats.write).toBeGreaterThan(0);
    expect(stats.dictation).toBeGreaterThan(0);
    expect(stats.opencloze).toBeGreaterThan(0);
    expect(stats.fix).toBeGreaterThan(0);
    expect(stats.bank).toBeGreaterThan(0);
    expect(stats.noun).toBeGreaterThan(0);
  });

  it('has no item kind that is neither checked nor known to need no typed check', () => {
    expect(unknownKinds.slice(0, 30)).toEqual([]);
  });

  it('rejects nothing', () => {
    const bad = cases.filter((c) => !c.ok);
    const lines = bad.slice(0, 30).map((c) => `${c.file} ${c.id} [${c.kind}${c.strict ? ',strict' : ',lenient'}] typed=<${c.typed}> expected=<${c.expected}>`);
    expect(`${bad.length} of ${cases.length} rejected\n${lines.join('\n')}`).toBe(`0 of ${cases.length} rejected\n`);
  });
});
