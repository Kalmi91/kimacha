// Enforcement for the es A2 past unit: it holds the past-tense lessons and nothing else, and the haber lesson teaches only
// the past forms of haber (no future / conditional).
import syllabus from '@/data/grammar/syllabus.json';
import { getGrammarTopic } from '@/lib/games/content';

const PAST_TOPICS = ['imperfecto', 'indefinido-imperfecto', 'indefinido-irregular', 'indefinido-regular', 'haber-impersonal-tiempos', 'perfecto', 'perfecto-vs-indefinido'];

describe('a2-pasado unit', () => {
  const inUnit = (syllabus as { topics: { id: string; unit: string }[] }).topics.filter((t) => t.unit === 'a2-pasado').map((t) => t.id);

  it('contains exactly the past-tense topics', () => {
    expect([...inUnit].sort()).toEqual([...PAST_TOPICS].sort());
  });

  it('has no estar-gerundio and no hace-desde-hace (they are not past tenses)', () => {
    expect(inUnit).not.toContain('estar-gerundio');
    expect(inUnit).not.toContain('hace-desde-hace');
  });

  it('every topic of the unit has a lesson', () => {
    for (const id of PAST_TOPICS) expect(getGrammarTopic('es', id)).toBeTruthy();
  });
});

// a future (habrá, habrán) or conditional (habría, habrían ...) form of haber
const FUTURE_HABER = /(^|[^\p{L}])habr(á|a|án|an|ás|as|é|e|emos|éis|eis|ía|ia|ías|ias|íamos|iamos|ían|ian|íais|iais)(?![\p{L}])/iu;
// the key that holds the explanation of a WRONG answer: it may name the form the learner must not use
const WRONG_EXPLANATION_KEYS = new Set(['wrong']);

describe('haber-impersonal-tiempos', () => {
  it('has no future or conditional form of haber outside the explanation of a wrong answer', () => {
    const hits: string[] = [];
    const walk = (o: unknown, path: string): void => {
      if (typeof o === 'string') {
        if (FUTURE_HABER.test(o)) hits.push(`${path}: ${o.slice(0, 60)}`);
      } else if (Array.isArray(o)) o.forEach((v, i) => walk(v, `${path}[${i}]`));
      else if (o && typeof o === 'object') {
        for (const [k, v] of Object.entries(o)) if (!WRONG_EXPLANATION_KEYS.has(k)) walk(v, `${path}.${k}`);
      }
    };
    walk(getGrammarTopic('es', 'haber-impersonal-tiempos'), 'lesson');
    expect(hits).toEqual([]);
  });

  it('the pattern catches the forms it is meant for', () => {
    for (const w of ['Habrá fiesta.', 'habrán', 'Habría tiempo', 'habrías', 'no habrá nada']) expect(FUTURE_HABER.test(w)).toBe(true);
    for (const w of ['había', 'hubo', 'hay', 'habrase', 'Hablaba']) expect(FUTURE_HABER.test(w)).toBe(false);
  });
});
