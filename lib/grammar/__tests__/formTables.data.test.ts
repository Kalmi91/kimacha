// Every word-form table of every course has what the D2 table needs: one entry per word, with a meaning in every
// learner language, and a layout that fits a phone without sideways scrolling.
import fs from 'fs';
import path from 'path';

import { colorForm } from '@/lib/grammar/formColors';
import { formModel, planFormTable, FORM_MAX_COLUMNS } from '@/lib/grammar/formTable';
import { isConjugationTable } from '@/lib/grammar/tableShape';
import type { ContentLang, LessonBlock } from '@/lib/grammar/lessonTypes';

type TableBlock = Extract<LessonBlock, { kind: 'table' }>;

const COURSES = ['es', 'en', 'de', 'hu'] as const;
const ROOT = path.join(__dirname, '../../../data/games/grammar');

const tables = COURSES.flatMap((course) =>
  fs.readdirSync(path.join(ROOT, course)).flatMap((file) => {
    const lesson = JSON.parse(fs.readFileSync(path.join(ROOT, course, file), 'utf8')) as { body?: LessonBlock[] };
    return (lesson.body ?? [])
      .filter((b): b is TableBlock => b.kind === 'table')
      .map((table) => ({ course, id: `${course}/${file.replace('.json', '')}#${table.id}`, table }));
  }),
);
const formTables = tables.filter((t) => t.table.forms);
const learnerLangs = (course: string) => COURSES.filter((lang) => lang !== course) as ContentLang[];

/** "segu|í" with the new letters in brackets. */
const shown = (form: string, verb: string, lang: string) =>
  colorForm(form, verb, lang)
    .map((p) => (p.stem ? p.text : `[${p.text}]`))
    .join('');

describe('word-form table data', () => {
  it('covers all four courses', () => {
    for (const course of COURSES) expect(formTables.filter((t) => t.course === course).length).toBeGreaterThan(5);
  });

  it('leaves no conjugation table without its words and meanings', () => {
    const bare = tables.filter((t) => !t.table.forms && isConjugationTable(t.table.header, t.table.rows));
    expect(bare.map((t) => t.id)).toEqual([]);
  });

  it('has one entry per word, each with a meaning in every learner language', () => {
    const wrong = formTables.flatMap(({ course, id, table }) => {
      const words = table.formsByRow ? table.rows.length : table.header.length - 1;
      if (table.forms!.length !== words) return [`${id}: ${table.forms!.length} entries for ${words} words`];
      return table.forms!.flatMap((form) =>
        learnerLangs(course)
          .filter((lang) => !form[lang]?.trim())
          .map((lang) => `${id} ${form.verb}: no ${lang}`),
      );
    });
    expect(wrong).toEqual([]);
  });

  it.each([360, 420])('fits a %i dp phone, at most four words side by side', (phone) => {
    const room = phone - 32;
    const wrong = formTables.flatMap(({ course, id, table }) =>
      learnerLangs(course).flatMap((lang) => {
        const plan = planFormTable(formModel(table, lang, course)!, room);
        if (plan.mode === 'stack') return [];
        return plan.pages
          .filter((page) => page.length > FORM_MAX_COLUMNS || plan.personWidth + page.reduce((sum, c) => sum + plan.widths[c], 0) > room)
          .map(() => `${id} (${lang})`);
      }),
    );
    expect(wrong).toEqual([]);
  });

  it('colouring never loses a letter', () => {
    const wrong = formTables.flatMap(({ course, id, table }) => {
      const model = formModel(table, 'en', course)!;
      return model.columns.flatMap((column) =>
        column.cells
          .filter((cell) => colorForm(cell.form, column.verb, course, { stem: column.stem }).map((p) => p.text).join('') !== cell.form)
          .map((cell) => `${id}: ${cell.form}`),
      );
    });
    expect(wrong).toEqual([]);
  });

  it.each([
    ['es', 'tener', 'tuve', 't[uve]'],
    ['es', 'tener', 'tuviste', 't[uviste]'],
    ['es', 'hacer', 'hice', 'h[i]c[e]'],
    ['es', 'seguir', 'seguí', 'segu[í]'],
    ['es', 'seguir', 'siguió', 's[i]gu[ió]'],
    ['es', 'hablar', 'hablé', 'habl[é]'],
    ['es', 'hablar', 'hablaré', 'hablar[é]'],
    ['es', 'ser', 'fuiste', '[fuiste]'],
    ['es', 'ser', 'soy', '[soy]'],
    ['es', 'ir', 'iba', '[iba]'],
    ['de', 'gehen', 'gegangen', '[ge]g[angen]'],
    ['de', 'schreiben', 'schrieb', 'schr[ie]b'],
    ['de', 'bleiben', 'blieb', 'bl[ie]b'],
    ['de', 'schreiben', 'schreibst', 'schreib[st]'],
    ['de', 'sein', 'wärst', '[wärst]'],
    ['en', 'be', 'were', '[were]'],
    ['hu', 'segíteni', 'segítsen', 'segít[sen]'],
    ['hu', 'megmond', 'megmondanád', 'megmond[anád]'],
  ])('%s %s: %s', (lang, verb, form, expected) => {
    expect(shown(form, verb, lang).replace(/\]\[/g, '')).toBe(expected);
  });
});
