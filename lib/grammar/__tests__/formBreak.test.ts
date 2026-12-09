// Forms of several words are drawn on two lines the same way in every cell of a table.
import { breakCompound, colorForm } from '@/lib/grammar/formColors';
import { formModel, planFormTable } from '@/lib/grammar/formTable';
import perfecto from '@/data/games/grammar/es/perfecto.json';
import presente from '@/data/games/grammar/es/presente-regular.json';
import type { LessonV2 } from '@/lib/grammar/lessonTypes';

const lines = (form: string, verb: string, lang: string, stem?: string) =>
  breakCompound(colorForm(form, verb, lang, { stem }))
    .map((p) => p.text)
    .join('');

const table = (lesson: unknown, id: string) => (lesson as LessonV2).body.find((b) => b.kind === 'table' && b.id === id) as Extract<LessonV2['body'][number], { kind: 'table' }>;

describe('breakCompound', () => {
  it.each([
    ['ha visto', 'ver', 'es', undefined, 'ha\nvisto'],
    ['habéis escrito', 'escribir', 'es', undefined, 'habéis\nescrito'],
    ['ha ido', 'ir', 'es', undefined, 'ha\nido'],
    ['acabo de trabajar', 'trabajar', 'es', undefined, 'acabo de\ntrabajar'],
    ['mennem kellett volna', 'menni', 'hu', undefined, 'mennem\nkellett volna'],
    ['hívd fel', 'felhív', 'hu', 'hív', 'hívd\nfel'],
    ['hätte gemacht', 'haben', 'de', undefined, 'hätte\ngemacht'],
    ['hablo', 'hablar', 'es', undefined, 'hablo'],
  ])('%s', (form, verb, lang, stem, expected) => {
    expect(lines(form, verb, lang, stem)).toBe(expected);
  });
});

describe('planFormTable breakCompounds', () => {
  const model = formModel(table(perfecto, 'perfecto'), 'en', 'es')!;

  it('is on when a two-word form does not fit its column on a phone', () => {
    expect(planFormTable(model, 358).breakCompounds).toBe(true);
  });

  it('is off where the columns are wide', () => {
    expect(planFormTable(model, 718).breakCompounds).toBe(false);
  });

  it('is off on a table of single words', () => {
    expect(planFormTable(formModel(table(presente, 'presente-regular'), 'en', 'es')!, 358).breakCompounds).toBe(false);
  });
});