// The table deck asks only what the lesson itself asks outside the deck (glossary words, typed answers, the correct option).
import { getGrammarTopic, getGrammarTopicIds } from '@/lib/games/content';
import { askedForms, askedTableCellsForLesson, initDeckState, mergeDeckState, tableCellsForLesson } from '../tableDeck';
import { lessonFor } from '../syllabus';

const asks = (asked: string, form: string): boolean => {
  const f = form.normalize('NFC').toLowerCase().trim();
  const esc = f.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return new RegExp(`(?<![\\p{L}\\p{N}])${esc}(?![\\p{L}\\p{N}])`, 'u').test(asked);
};
const isAsked = (asked: string, answer: string): boolean => answer.split(' / ').some((f) => asks(asked, f));

describe('table deck asks only what the lesson asks', () => {
  it('indefinido-irregular: no "we said" (dijimos), but dijeron stays', () => {
    const ids = askedTableCellsForLesson(lessonFor('es', 'indefinido-irregular')!).map((c) => c.id);
    expect(ids.some((id) => id.endsWith('::nosotros::decir'))).toBe(false);
    expect(ids.some((id) => id.endsWith('::ellos/ellas/ustedes::decir'))).toBe(true);
    // the plain table function still has the full table
    expect(tableCellsForLesson(lessonFor('es', 'indefinido-irregular')!).some((c) => c.id.endsWith('::nosotros::decir'))).toBe(true);
  });

  for (const lang of ['es', 'en']) {
    it(`${lang}: every cell is asked by its lesson, or the lesson fell back to the unfiltered cells`, () => {
      for (const id of getGrammarTopicIds(lang)) {
        const lesson = getGrammarTopic(lang, id)!;
        // a `verbChips` table keeps every cell on purpose (tableDeckChips.test.ts), the other tables of the lesson stay checked
        const chipTables = new Set(lesson.body.flatMap((b) => (b.kind === 'table' && b.verbChips ? [b.id] : [])));
        const cells = askedTableCellsForLesson(lesson, lang).filter((c) => !chipTables.has(c.id.split('::')[0]));
        if (cells.length === 0) continue;
        const asked = Array.from(askedForms(lesson)).join('\n');
        const askedCells = cells.filter((c) => isAsked(asked, c.answer));
        if (askedCells.length !== cells.length) {
          // fallback: the filter would have left fewer than 2 cells
          expect({ id, fellBack: askedCells.length < 2 }).toEqual({ id, fellBack: true });
        }
      }
    });
  }

  it('mergeDeckState drops a persisted cell id that is no longer in the deck', () => {
    const cells = askedTableCellsForLesson(lessonFor('es', 'indefinido-irregular')!);
    const persisted = initDeckState([...cells, { id: 'indefinido-fuerte-2::nosotros::decir' }]);
    const merged = mergeDeckState(cells, 'indefinido-irregular', persisted);
    expect(merged.cells.map((c) => c.id).sort()).toEqual(cells.map((c) => c.id).sort());
  });
});
