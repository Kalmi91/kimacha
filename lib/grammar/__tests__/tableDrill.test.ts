// A tableDrill body block puts a "practice these tables" button right after a group of tables; its deck holds only
// the cells of the named tables (lib/grammar/tableDeck.ts tableDrillCells). indefinido-irregular has three groups.
import { askedTableCellsForLesson, tableDrillCells } from '../tableDeck';
import { lessonFor } from '../syllabus';
import type { LessonBlock } from '../lessonTypes';

const lesson = lessonFor('es', 'indefinido-irregular')!;
const body = lesson.body as LessonBlock[];
const tableId = (i: number) => {
  const b = body[i];
  return b.kind === 'table' ? b.id : `not a table at ${i}`;
};
const drillAt = (i: number) => {
  const b = body[i];
  return b.kind === 'tableDrill' ? b.tables : null;
};

// [drill index, table indices, the verbs of the group]
const GROUPS: [number, number[], string[]][] = [
  [6, [3, 4, 5], ['tener', 'estar', 'poder', 'hacer', 'poner', 'saber', 'venir', 'decir', 'ser', 'ir', 'dar']],
  [15, [12, 13, 14], ['pedir', 'dormir', 'sentir', 'seguir', 'servir', 'vestirse', 'despedirse', 'leer', 'creer', 'oír', 'caer']],
  [25, [20, 21, 22, 23, 24], ['llegar', 'empezar', 'buscar', 'ver', 'explicar']],
];

describe('indefinido-irregular: practice buttons per table group', () => {
  it('has exactly three tableDrill blocks, each right after its own tables', () => {
    const drills = body.map((b, i) => (b.kind === 'tableDrill' ? i : -1)).filter((i) => i >= 0);
    expect(drills).toEqual(GROUPS.map(([at]) => at));
    for (const [at, tables] of GROUPS) {
      expect(drillAt(at)).toEqual(tables.map(tableId));
      expect(tables[tables.length - 1]).toBe(at - 1);
    }
  });

  it('each group deck holds exactly the cells of its own tables, the three together are the whole deck', () => {
    const all = askedTableCellsForLesson(lesson);
    const groups = GROUPS.map(([at]) => tableDrillCells(all, drillAt(at)!));
    GROUPS.forEach(([, , verbs], gi) => {
      expect(groups[gi].length).toBeGreaterThan(0);
      expect(new Set(groups[gi].map((c) => c.verb))).toEqual(new Set(verbs));
    });
    expect(groups.flat().map((c) => c.id).sort()).toEqual(all.map((c) => c.id).sort());
  });

  it('the spelling-change group asks llegué, empecé, busqué, vi, expliqué and nothing of the strong stems', () => {
    const all = askedTableCellsForLesson(lesson);
    const answers = tableDrillCells(all, drillAt(25)!).map((c) => c.answer);
    for (const form of ['llegué', 'empecé', 'busqué', 'vi', 'expliqué']) expect(answers).toContain(form);
    const strong = new Set(tableDrillCells(all, drillAt(6)!).map((c) => c.answer));
    expect(answers.filter((a) => strong.has(a))).toEqual([]);
  });

  it('the bottom full-lesson deck is unchanged', () => {
    expect(askedTableCellsForLesson(lesson).length).toBe(FULL_DECK_CELLS);
  });
});

// the full deck's size before the group buttons were added
const FULL_DECK_CELLS = 66;
