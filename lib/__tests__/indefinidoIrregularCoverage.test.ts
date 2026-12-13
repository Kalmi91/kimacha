// Coverage check for the transform items of the merged `indefinido-irregular` lesson (it replaces indefinido10Coverage.test.ts of
// the removed `indefinido-10-verbos`, and takes in the old `indefinido-cambios-raiz`). Ported: the item count, the exact wordIds,
// the verb + person classification of every answer, the verb and person coverage, no duplicate prompt, negative / question items.
// It measures coverage, not grammatical correctness (that is audit-games.mjs + a human read-through).

import fs from 'fs';
import path from 'path';
import type { LessonV2 } from '@/lib/grammar/lessonTypes';
import { isTransformItem } from '@/lib/games/content';
import { getOpenWords } from '@/data/openWords';

const FILE = path.join(__dirname, '..', '..', 'data', 'games', 'grammar', 'es', 'indefinido-irregular.json');
const lesson: LessonV2 = JSON.parse(fs.readFileSync(FILE, 'utf8'));
const transformItems = lesson.items.filter(isTransformItem);

// The words the transform items teach: exactly these wordIds (a wordId is the `id` of a words-open card), no more, no fewer.
// A new sentence with a new word is a deliberate change of this list.
const ALLOWED_WORD_IDS = [
  '2', '3', '11', '16', '28', '33', '39', '40', '42', '45', '50', '51', '52', '53', '74', '76', '77', '117', '118',
  '119', '120', '121', '129', '140', '145', '149', '150', '172', '173', '176', '206', '208', '213', '215', '221',
  '222', '223', '246', '250', '254', '255', '257', '261', '271', '274', '284', '285', '286', '290', '382', '610',
  '625', '628', '632', '652', '666', '673', '707', '745', '975', '1019', '1025', '1650', '3357', '4421',
];

// verb -> yo, tú, él, nosotros, ellos forms (the person is decided from the answer text, whole-word match so that "tuvo" does not
// match "estuvo"). fue / fui is ser and ir at once.
const PERSONS = ['yo', 'tu', 'el', 'nosotros', 'ellos'];
const VERB_FORMS: Record<string, string> = {
  hacer: 'hice hiciste hizo hicimos hicieron',
  'ser-ir': 'fui fuiste fue fuimos fueron',
  estar: 'estuve estuviste estuvo estuvimos estuvieron',
  tener: 'tuve tuviste tuvo tuvimos tuvieron',
  saber: 'supe supiste supo supimos supieron',
  poder: 'pude pudiste pudo pudimos pudieron',
  leer: 'leí leíste leyó leímos leyeron',
  oír: 'oí oíste oyó oímos oyeron',
  caer: 'caí caíste cayó caímos cayeron',
  creer: 'creí creíste creyó creímos creyeron',
  dormir: 'dormí dormiste durmió dormimos durmieron',
  pedir: 'pedí pediste pidió pedimos pidieron',
  seguir: 'seguí seguiste siguió seguimos siguieron',
  servir: 'serví serviste sirvió servimos sirvieron',
  vestir: 'vestí vestiste vistió vestimos vistieron',
  sentir: 'sentí sentiste sintió sentimos sintieron',
  buscar: 'busqué buscaste buscó buscamos buscaron',
  llegar: 'llegué llegaste llegó llegamos llegaron',
};
// ser / ir and the strong-stem verbs carry the lesson: each is asked in at least two persons (hacer is asked once)
const STRONG = ['ser-ir', 'estar', 'tener', 'saber', 'poder'];

const wordsOf = (answer: string): string[] => answer.replace(/[¿?.,]/g, '').split(/\s+/).map((w) => w.toLowerCase());

function classify(answer: string): { verb: string; person: string } | null {
  const words = wordsOf(answer);
  for (const [verb, forms] of Object.entries(VERB_FORMS)) {
    const list = forms.split(' ');
    for (let i = 0; i < PERSONS.length; i++) if (words.includes(list[i])) return { verb, person: PERSONS[i] };
  }
  return null;
}

describe('indefinido-irregular transform coverage', () => {
  it('has exactly 34 transform items', () => {
    expect(transformItems.length).toBe(34);
  });

  it('the wordIds union is exactly the taught card ids, and each is a real words-open card', () => {
    const used = new Set<string>();
    for (const item of transformItems) for (const id of item.wordIds) used.add(id);
    expect([...used].sort()).toEqual([...ALLOWED_WORD_IDS].sort());
    const cards = new Set(getOpenWords().map((w) => String(w.id)));
    expect([...used].filter((id) => !cards.has(id))).toEqual([]);
  });

  it('every answer classifies to a known verb + person', () => {
    expect(transformItems.filter((i) => classify(i.answer) === null).map((i) => i.answer)).toEqual([]);
  });

  it('every verb of the lesson is asked, ser / ir, estar, tener, saber, poder in at least two persons', () => {
    const personsByVerb: Record<string, Set<string>> = {};
    for (const item of transformItems) {
      const c = classify(item.answer)!;
      (personsByVerb[c.verb] ??= new Set()).add(c.person);
    }
    for (const verb of Object.keys(VERB_FORMS)) expect(personsByVerb[verb]?.size ?? 0).toBeGreaterThanOrEqual(STRONG.includes(verb) ? 2 : 1);
  });

  it('all five persons occur', () => {
    const seen = new Set(transformItems.map((i) => classify(i.answer)!.person));
    expect([...seen].sort()).toEqual([...PERSONS].sort());
  });

  it('no duplicate prompt.es, and no prompt equal to its answer', () => {
    const prompts = transformItems.map((i) => i.prompt.es);
    expect(new Set(prompts).size).toBe(prompts.length);
    expect(transformItems.filter((i) => i.prompt.es === i.answer)).toEqual([]);
  });

  it('has negative and question items', () => {
    expect(transformItems.filter((i) => /^No /.test(i.prompt.es.trim())).length).toBeGreaterThanOrEqual(1);
    expect(transformItems.filter((i) => i.prompt.es.trim().startsWith('¿')).length).toBeGreaterThanOrEqual(5);
  });
});
