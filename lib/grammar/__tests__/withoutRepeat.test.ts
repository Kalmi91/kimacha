// FB914: the explanation on the answer card keeps only what is needed; the right sentence already stands above it.
import { withoutRepeat } from '@/lib/grammar/resultDetail';
import { TERM_DEFINITIONS } from '@/lib/grammar/termDefinitions';
import { lessonFor } from '@/lib/grammar/syllabus';
import { readdirSync } from 'node:fs';

const S = 'Hoy no hay ninguna clase en la escuela.';

it('cuts the tail that repeats the right sentence, in every interface language', () => {
  expect(withoutRepeat(`Clase is feminine; correctly: ${S}`, S)).toBe('Clase is feminine.');
  expect(withoutRepeat(`A clase nőnemű; helyesen: ${S}`, S)).toBe('A clase nőnemű.');
  expect(withoutRepeat(`Clase ist feminin. Richtig: ${S}`, S)).toBe('Clase ist feminin.');
  expect(withoutRepeat('So it is feminine, correct: ninguna', S, 'ninguna')).toBe('So it is feminine.');
});

it('cuts an example in brackets that is a piece of the right sentence', () => {
  const r = 'Hoy no voy a comer nada.';
  expect(withoutRepeat('The negative word goes after the verb with no (no voy a comer nada).', r)).toBe('The negative word goes after the verb with no.');
  const other = 'The negative word goes after the verb with no (no veo a nadie).';
  expect(withoutRepeat(other, r)).toBe(other);
  const oneWord = 'The negative word goes after the verb (nada).';
  expect(withoutRepeat(oneWord, r)).toBe(oneWord);
});

it('keeps an ending that says something new', () => {
  const t = 'Ninguno stands without a noun; compare: No tengo ninguno.';
  expect(withoutRepeat(t, S)).toBe(t);
  const long = `This is not about a habit, the correct form here is: ${S}`;
  expect(withoutRepeat(long, S)).toBe(long);
});

it('a term definition never holds the answer of a task that asks for that term', () => {
  const found: string[] = [];
  for (const course of ['es', 'en', 'de']) {
    for (const f of readdirSync(`data/games/grammar/${course}`)) {
      const lesson = lessonFor(course, f.replace('.json', ''));
      for (const it of lesson?.items ?? []) {
        if (!('kind' in it) || it.kind !== 'form') continue;
        const d = TERM_DEFINITIONS[it.verb.trim().toLowerCase()];
        // the mood lesson asks which of the three moods it is: the definition has to name all three
        if (!d || it.verb === 'modo' || it.answer.length < 3) continue;
        const esc = it.answer.toLowerCase().replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
        for (const [ui, text] of Object.entries(d)) {
          // plain prose in the learned language itself (der, die, das) gives nothing away
          if (ui === course) continue;
if (new RegExp(`(?<!\\p{L})${esc}(?!\\p{L})`, 'u').test(text.toLowerCase())) found.push(`${course} ${it.id}: ${it.answer}`);
        }
      }
    }
  }
  expect([...new Set(found)]).toEqual([]);
});
