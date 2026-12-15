// The reworked estar + gerund lesson (A2 pilot, 2026-12-14): one build section, the estar table before the gerund table,
// 16 gerunds (8 regular, then 8 irregular), no word-bank / find-and-fix tasks, estar forms asked before gerund forms,
// and a table deck that drills the estar forms and all 16 gerunds.
import { lessonFor } from '../syllabus';
import { askedTableCellsForLesson } from '../tableDeck';

const lesson = lessonFor('es', 'estar-gerundio')!;

const REGULAR = ['hablando', 'trabajando', 'estudiando', 'cocinando', 'comiendo', 'bebiendo', 'viviendo', 'escribiendo'];
const IRREGULAR = ['pidiendo', 'diciendo', 'sintiendo', 'viniendo', 'durmiendo', 'muriendo', 'leyendo', 'yendo'];

describe('estar-gerundio pilot lesson', () => {
  const tables = lesson.body.flatMap((b) => (b.kind === 'table' ? [b] : []));

  it('has one build section instead of separate usage / contrast / tip blocks', () => {
    const kinds = lesson.body.map((b) => b.kind);
    expect(kinds).toEqual(['text', 'list', 'table', 'table']);
    const list = lesson.body[1];
    if (list.kind !== 'list') throw new Error('expected a list');
    expect(list.title?.en).toBe('How to build it');
    // 4 build rules + 5 usage points + 3 contrast pairs
    expect(list.items).toHaveLength(12);
    // no example cards under the points: each line carries its own example in parentheses
    expect(list.noExamples).toBe(true);
    expect(list.items.every((i) => i.examples.length === 0)).toBe(true);
    expect(list.items.every((i) => /\([^)]+\)\.$/.test(i.text.en) && /\([^)]+\)\.$/.test(i.text.es))).toBe(true);
  });

  it('puts the estar table before the gerund table', () => {
    expect(tables.map((t) => t.id)).toEqual(['estar-presente', 'gerundio']);
  });

  it('lists 16 gerunds, 8 regular first and then 8 irregular', () => {
    const gerund = tables.find((t) => t.id === 'gerundio')!;
    expect(gerund.rows.map((r) => r[1])).toEqual([...REGULAR, ...IRREGULAR]);
    expect(gerund.forms).toHaveLength(16);
    for (const f of gerund.forms!) {
      expect(f.en && f.hu && f.de).toBeTruthy();
    }
    // the irregular half is the marked half
    expect(gerund.marks!.slice(0, 8).every((m) => m[1] === '')).toBe(true);
    expect(gerund.marks!.slice(8).every((m) => m[1] !== '')).toBe(true);
  });

  it('has no word-bank and no find-and-fix tasks', () => {
    const kinds = new Set(lesson.items.map((i) => ('kind' in i && i.kind ? i.kind : 'pick')));
    expect(kinds.has('bank')).toBe(false);
    expect(kinds.has('fix')).toBe(false);
  });

  it('asks the four estar forms before the gerunds', () => {
    const forms = lesson.items.filter((i) => 'kind' in i && i.kind === 'form') as { table: string; answer: string }[];
    expect(forms.map((f) => f.table)).toEqual([...Array(4).fill('estar-presente'), ...Array(8).fill('gerundio')]);
    expect(forms.slice(0, 4).map((f) => f.answer)).toEqual(['estoy', 'estás', 'está', 'están']);
  });

  it('drills 5 estar cells and all 16 gerunds in the table deck', () => {
    const cells = askedTableCellsForLesson(lesson, 'es');
    const estar = cells.filter((c) => c.id.startsWith('estar-presente::'));
    const gerund = cells.filter((c) => c.id.startsWith('gerundio::'));
    expect(estar.map((c) => c.answer)).toEqual(['estoy', 'estás', 'está', 'estamos', 'están']);
    expect(gerund.map((c) => c.answer)).toEqual([...REGULAR, ...IRREGULAR]);
    expect(cells).toHaveLength(21);
  });
});
