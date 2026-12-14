// indefinido-irregular: the changed letters are marked by hand in `marks` (tables) and
// `mark` (list examples). The hu / de files of the lesson are string overlays keyed by the
// English text (no body of their own), so the one data file below serves all three source languages.
import lessonJson from '@/data/games/grammar/es/indefinido-irregular.json';
import type { LessonBlock, LessonV2 } from '../lessonTypes';
import { splitMarked, stripMarks } from '../markedParts';

const lesson = lessonJson as unknown as LessonV2;
type TableB = Extract<LessonBlock, { kind: 'table' }>;
const tables = lesson.body.filter((b): b is TableB => b.kind === 'table' && b.id.startsWith('ind-cr-'));

function markedCell(form: string): string | undefined {
  for (const t of tables) {
    for (let r = 0; r < t.rows.length; r++) {
      for (let c = 0; c < t.rows[r].length; c++) {
        if (t.rows[r][c] === form) return t.marks?.[r]?.[c];
      }
    }
  }
  return undefined;
}

describe('indefinido-irregular marks', () => {
  it('has three tables, each with marks of the same shape as rows', () => {
    expect(tables.map((t) => t.id)).toEqual(['ind-cr-e-i', 'ind-cr-e-i-2', 'ind-cr-i-y']);
    for (const t of tables) {
      expect(t.marks).toBeDefined();
      expect(t.marks!.length).toBe(t.rows.length);
      t.marks!.forEach((row, ri) => expect(row.length).toBe(t.rows[ri].length));
    }
  });

  it('removing the brackets gives the row cell (or the cell is empty)', () => {
    for (const t of tables) {
      t.marks!.forEach((row, ri) =>
        row.forEach((m, ci) => {
          if (m !== '') expect(stripMarks(m)).toBe(t.rows[ri][ci]);
        }),
      );
    }
  });

  it.each([
    ['pidió', 'p[i]dió'],
    ['pidieron', 'p[i]dieron'],
    ['durmió', 'd[u]rmió'],
    ['durmieron', 'd[u]rmieron'],
    ['sintió', 's[i]ntió'],
    ['siguió', 's[i]guió'],
    ['siguieron', 's[i]guieron'],
    ['sirvió', 's[i]rvió'],
    ['leyó', 'le[y]ó'],
    ['leyeron', 'le[y]eron'],
    ['creyó', 'cre[y]ó'],
    ['oyó', 'o[y]ó'],
    ['cayó', 'ca[y]ó'],
    ['leíste', 'le[í]ste'],
    ['se vistió', 'se v[i]stió'],
  ])('%s is marked on the right letter', (form, expected) => {
    expect(markedCell(form)).toBe(expected);
  });

  it('forms that do not change are not marked', () => {
    for (const f of ['pedí', 'pediste', 'pedimos', 'dormí', 'seguimos']) expect(markedCell(f)).toBe('');
  });

  it('list examples with a mark: brackets removed equal the sentence, at least one is marked', () => {
    let count = 0;
    for (const b of lesson.body) {
      if (b.kind !== 'list') continue;
      for (const it of b.items) {
        for (const ex of it.examples) {
          if (ex.mark === undefined) continue;
          count++;
          expect(stripMarks(ex.mark)).toBe(ex.es);
          expect(splitMarked(ex.mark).some((p) => p.marked)).toBe(true);
        }
      }
    }
    expect(count).toBeGreaterThanOrEqual(8);
  });
});
