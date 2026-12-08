// Part C of the "changed letters highlighted in every conjugation table" work: the future, compound,
// subjunctive and imperative lessons. `marks` has the shape of `rows`; a cell is '' (regular) or the
// form with the unpredictable letters in square brackets. `rows` is never changed.
import type { LessonBlock, LessonV2 } from '../lessonTypes';
import { stripMarks } from '../markedParts';

const LESSONS = [
  'futuro-simple',
  'condicional-simple',
  'futuro-condicional-perfecto',
  'perfecto',
  'pluscuamperfecto',
  'subjuntivo-perfecto',
  'subjuntivo-presente-forma',
  'subjuntivo-imperfecto',
  'subjuntivo-disparadores',
  'ojala-quizas',
  'temporales-subjuntivo',
  'condicionales-tipo2-3',
  'imperativo-afirmativo',
  'imperativo-negativo',
] as const;

type TableB = Extract<LessonBlock, { kind: 'table' }>;

function load(slug: string): LessonV2 {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  return require(`@/data/games/grammar/es/${slug}.json`) as LessonV2;
}
const tablesOf = (slug: string): TableB[] =>
  load(slug).body.filter((b): b is TableB => b.kind === 'table');

/** every mark found for a cell with exactly this form, in this lesson */
function marksFor(slug: string, form: string): string[] {
  const out: string[] = [];
  for (const t of tablesOf(slug)) {
    t.rows.forEach((row, r) =>
      row.forEach((cell, c) => {
        if (cell === form && t.marks) out.push(t.marks[r][c]);
      }),
    );
  }
  return out;
}

describe('marks in the future / compound / subjunctive / imperative lessons', () => {
  it.each(LESSONS)('%s: marks (when present) have the shape of rows and match the cells', (slug) => {
    for (const t of tablesOf(slug)) {
      if (!t.marks) continue;
      expect(t.marks.length).toBe(t.rows.length);
      t.marks.forEach((row, ri) => {
        expect(row.length).toBe(t.rows[ri].length);
        row.forEach((m, ci) => {
          if (m !== '') expect(stripMarks(m)).toBe(t.rows[ri][ci]);
        });
      });
    }
  });

  it('every lesson has at least one table with marks', () => {
    expect(LESSONS.filter((s) => !tablesOf(s).some((t) => t.marks))).toEqual([]);
  });

  it.each([
    ['futuro-simple', 'tendré', '[tendr]é'],
    ['futuro-simple', 'haré', '[har]é'],
    ['futuro-simple', 'hablaré', undefined],
    ['condicional-simple', 'podría', '[podr]ía'],
    ['condicional-simple', 'diría', '[dir]ía'],
    ['subjuntivo-presente-forma', 'tenga', 'ten[g]a'],
    ['subjuntivo-presente-forma', 'haga', 'ha[g]a'],
    ['subjuntivo-presente-forma', 'pueda', 'p[ue]da'],
    ['subjuntivo-presente-forma', 'sepa', '[sep]a'],
    ['subjuntivo-presente-forma', 'vaya', '[vay]a'],
    ['subjuntivo-presente-forma', 'hable', ''],
    ['subjuntivo-imperfecto', 'tuviera', '[tuv]iera'],
    ['subjuntivo-imperfecto', 'hiciera', '[hic]iera'],
    ['subjuntivo-imperfecto', 'supiera', '[sup]iera'],
    ['subjuntivo-imperfecto', 'fuera', '[fuera]'],
    ['subjuntivo-imperfecto', 'comiera', ''],
    ['perfecto', 'he hecho', 'he [hecho]'],
    ['perfecto', 'han visto', 'han [visto]'],
    ['perfecto', 'ha hablado', ''],
    ['pluscuamperfecto', 'había dicho', 'había [dicho]'],
    ['futuro-condicional-perfecto', 'habré escrito', 'habré [escrito]'],
    ['futuro-condicional-perfecto', 'habrás vuelto', 'habrás [vuelto]'],
    ['subjuntivo-perfecto', 'haya hecho', 'haya [hecho]'],
    ['subjuntivo-disparadores', 'vengas', 'ven[g]as'],
    ['subjuntivo-disparadores', 'tiene', 't[ie]ne'],
    ['ojala-quizas', 'puedo', 'p[ue]do'],
    ['temporales-subjuntivo', 'llegues', 'lle[gu]es'],
    ['temporales-subjuntivo', 'salga', 'sal[g]a'],
    ['condicionales-tipo2-3', 'habría hecho', 'habría [hecho]'],
    ['condicionales-tipo2-3', 'sabría', '[sabr]ía'],
    ['imperativo-afirmativo', 'haz', '[haz]'],
    ['imperativo-afirmativo', 'sé', '[sé]'],
    ['imperativo-afirmativo', 've', '[ve]'],
    ['imperativo-afirmativo', 'habla', ''],
    ['imperativo-negativo', 'no hagas', 'no ha[g]as'],
    ['imperativo-negativo', 'no vayas', 'no [vay]as'],
    ['imperativo-negativo', 'no hables', ''],
  ])('%s: %s -> %s', (slug, form, expected) => {
    const found = marksFor(slug, form);
    if (expected === undefined) {
      expect(found).toEqual([]); // regular table: no marks at all
      return;
    }
    expect(found.length).toBeGreaterThan(0);
    for (const m of found) expect(m).toBe(expected);
  });
});
