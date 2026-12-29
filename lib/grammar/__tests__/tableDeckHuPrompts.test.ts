// Every card of the Spanish table deck has its own prompt in Hungarian ("én csinálok", not "I do"), from the lesson's
// Hungarian sidecar (`deck::<cell id>` keys, lib/grammar/overlay.ts).
import { getGrammarSyllabus, lessonFor } from '../syllabus';
import { tableCellsForLesson } from '../tableDeck';

const lessons = getGrammarSyllabus()
  .map((t) => ({ id: t.id, lesson: lessonFor('es', t.id)! }))
  .map((l) => ({ ...l, cells: tableCellsForLesson(l.lesson) }))
  .filter((l) => l.cells.length > 0);

describe('table deck Hungarian prompts', () => {
  it('no card is without one', () => {
    expect(lessons.length).toBeGreaterThanOrEqual(31);
    expect(lessons.flatMap((l) => l.cells.filter((c) => !c.prompts?.hu).map((c) => `${l.id}: ${c.id}`))).toEqual([]);
  });

  it('no prompt belongs to a card that is not there any more', () => {
    const stale = lessons.flatMap((l) => {
      const ids = new Set(l.cells.map((c) => c.id));
      return Object.keys(l.lesson.deckPrompts?.hu ?? {}).filter((id) => !ids.has(id));
    });
    expect(stale).toEqual([]);
  });

  it('within a lesson no two cards share a prompt, so the prompt alone decides the answer', () => {
    const shared = lessons.flatMap((l) => {
      const prompts = l.cells.map((c) => c.prompts?.hu);
      return prompts.filter((p, i) => prompts.indexOf(p) !== i).map((p) => `${l.id}: ${p}`);
    });
    expect(shared).toEqual([]);
  });

  it('spot checks', () => {
    const hu = (lesson: string, person: string, verb: string) =>
      lessons.find((l) => l.id === lesson)!.cells.find((c) => c.person === person && c.verb === verb)?.prompts?.hu;
    expect(hu('presente-irregular', 'yo', 'hacer')).toBe('én csinálok');
    expect(hu('indefinido-regular', 'nosotros', 'comer')).toBe('mi ettünk');
    expect(hu('imperativo-afirmativo', 'usted', 'venir')).toBe('jöjjön! (ön)');
    expect(hu('interrogativos', 'where to', '')).toBe('hová');
  });
});
