// FB839, FB847, FB848, FB852 (learner feedback 2026-12-10..17): task types the learner asked to take out of a lesson, and
// no vosotros in the table rounds.
import { lessonFor } from '../syllabus';
import { A2_TOPICS } from '../a2Practice';
import { practiceFor } from '../lessonPractice';

const kindsOf = (topic: string) => new Set((lessonFor('es', topic)!.items as { kind?: string }[]).map((i) => i.kind));
const exercisesOf = (topic: string) => practiceFor('es', topic)!.exercises.map((e) => e.id);

describe('task types taken out on feedback', () => {
  it('FB839: futuro-simple has no matching task', () => {
    expect(kindsOf('futuro-simple').has('match')).toBe(false);
    expect(exercisesOf('futuro-simple')).not.toContain('match');
  });

  it.each(['indefinido-regular', 'indefinido-irregular'])('FB847: %s has no why task', (topic) => {
    expect(kindsOf(topic).has('why')).toBe(false);
    expect(exercisesOf(topic)).not.toContain('why');
  });

  it('FB848: haber-impersonal-tiempos has no form task', () => {
    expect(kindsOf('haber-impersonal-tiempos').has('form')).toBe(false);
  });

  it('every other A2 lesson keeps its six exercises', () => {
    const cut = ['futuro-simple', 'indefinido-regular', 'indefinido-irregular'];
    for (const topic of A2_TOPICS.filter((t) => !cut.includes(t))) {
      expect(exercisesOf(topic)).toEqual(['pick', 'match', 'why', 'order', 'trans', 'transform']);
    }
  });
});

describe('FB852: no vosotros in the table rounds', () => {
  it('no cell of any table round is a vosotros cell', () => {
    for (const topic of A2_TOPICS) {
      for (const tb of practiceFor('es', topic)!.a2!.tables) {
        for (const c of tb.cells) expect(`${topic} ${c.id} ${c.person.en}`).not.toMatch(/vosotr/i);
      }
    }
  });

  it('the displayed table keeps its vosotros row', () => {
    const shown = JSON.stringify(practiceFor('es', 'imperfecto')!.a2!.tables.map((tb) => [tb.rows, tb.verbs]));
    expect(shown).toMatch(/vosotros/i);
  });

  it('the tables still have cells to practise', () => {
    for (const topic of A2_TOPICS) {
      for (const tb of practiceFor('es', topic)!.a2!.tables) if (tb.cells.length === 0) throw new Error(`${topic} ${tb.id} has no cells`);
    }
  });
});

describe('FB837: the preterite or imperfect sentence about meeting your sister is explained', () => {
  it('ii2-05 says what conocí means and what conocía would mean, in every language', () => {
    const item = lessonFor('es', 'indefinido-imperfecto')!.items.find((i) => i.id === 'ii2-05') as unknown as { why: { en: string; es: string } };
    expect(item.why.en).toMatch(/someone for the first time[\s\S]*conocía/);
    expect(item.why.es).toMatch(/por primera vez[\s\S]*conocía/);
  });
});
