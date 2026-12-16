// The conditional lesson's tables are `verbChips` tables: the deck keeps every cell of them (15 verbs x 5 persons, no
// vosotros = 75), where other tables stay filtered by what the lesson itself asks.
import { lessonFor } from '../syllabus';
import { askedTableCellsForLesson, tableCellsForLesson } from '../tableDeck';
import type { GrammarTopicData } from '../../games/content';

describe('table deck: verbChips tables keep every cell', () => {
  it('condicional-simple asks all 75 cells', () => {
    const lesson = lessonFor('es', 'condicional-simple');
    expect(askedTableCellsForLesson(lesson, 'es')).toHaveLength(75);
    expect(tableCellsForLesson(lesson, 'es')).toHaveLength(75);
  });

  it('a lesson without the flag is filtered as before (futuro-simple, ser-estar)', () => {
    for (const id of ['futuro-simple', 'ser-estar']) {
      const lesson = lessonFor('es', id);
      const flagged = JSON.parse(JSON.stringify(lesson)) as GrammarTopicData;
      flagged.body.forEach((b) => { if (b.kind === 'table') b.verbChips = true; });
      const plain = askedTableCellsForLesson(lesson, 'es').length;
      // the flag keeps every cell; without it the count is the filtered one
      expect(askedTableCellsForLesson(flagged, 'es')).toHaveLength(tableCellsForLesson(lesson, 'es').length);
      // the counts of origin/main: futuro-simple asks 36 of its 40 cells, ser-estar all 10
      expect(plain).toBe(id === 'futuro-simple' ? 36 : 10);
      expect(tableCellsForLesson(lesson, 'es')).toHaveLength(id === 'futuro-simple' ? 40 : 10);
    }
    expect(askedTableCellsForLesson(lessonFor('es', 'ser-estar'), 'es')).toHaveLength(10);
  });
});
