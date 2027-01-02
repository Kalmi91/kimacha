import { atOnce } from '@/lib/inSlices';
import { buildFixWords, liveFix, type FixWords } from '@/lib/speech/chat/liveFix';
import { getOpenWords } from '@/data/openWords';
import { REAL_FORMS, REAL_VERBS, REAL_WORDS } from '@/lib/speech/chat/realWords';

let words: FixWords;
beforeAll(() => {
  words = atOnce(buildFixWords());
});
const right = (text: string, paused = false) => liveFix(text, words, paused)?.right ?? null;

describe('the green line while typing to María', () => {
  it.each([
    ['Yo tieno ', 'tengo'], ['yo sabo ', 'sé'], ['ayer tuví ', 'tuve'], ['el hacio ', 'hizo'], ['ellos dijieron ', 'dijeron'],
    ['ha rompido ', 'roto'], ['he escribido ', 'escrito'], ['yo conoco ', 'conozco'], ['quero comer ', 'quiero'], ['yo poní la mesa ', 'puse'],
  ])('a form made by the regular rule: %s', (text, form) => expect(right(text)).toBe(form));

  it.each([
    ['mi hermnao ', 'hermano'], ['la comidda ', 'comida'], ['la siudad ', 'ciudad'], ['quiero ablar ', 'hablar'], ['la jente ', 'gente'],
    ['el trabjo ', 'trabajo'], ['la escula ', 'escuela'], ['en la ofecina ', 'oficina'], ['un problama ', 'problema'], ['la bibloteca ', 'biblioteca'],
  ])('a slip: %s', (text, form) => expect(right(text)).toBe(form));

  it.each([
    'Yo vivo en Budapest con Eszter ', 'mi casita es bonita ', 'me levante temprano ', 'quiero verlo mañana ', 'ayer se vistió rápido ',
    'ella medió entre los dos ', 'el cedro es un árbol ', 'las poetas italianas ', 'no puedo quejarme ', 'vosotros habláis mucho ', 'un helado de chocolate ',
  ])('says nothing about right Spanish: %s', (text) => expect(right(text)).toBeNull());

  it('says nothing about a name, a missing accent or a message in another language', () => {
    expect(right('vivo con Hermnao ')).toBeNull();
    expect(right('manana como platanos ')).toBeNull();
    expect(right('holnap megyek a városba viage ')).toBeNull();
  });

  it('waits for the end of a word, and never finishes a word the learner is still typing', () => {
    expect(right('mi hermnao')).toBeNull();
    expect(right('mi hermnao', true)).toBe('hermano');
    expect(right('la bibliotec', true)).toBeNull();
  });

  it('shows the last wrong word', () => {
    expect(liveFix('Yo tieno una hermnaa ', words, false)).toEqual({ wrong: 'hermnaa', right: 'hermana' });
  });

  it('never touches a word of the cards, of their sentences or of the hand-written list', () => {
    const texts = new Set(getOpenWords().flatMap((c) => `${c.es} ${c.sentence_es}`.toLowerCase().match(/[\p{L}\p{M}]+/gu) ?? []));
    const all = [...texts, ...REAL_VERBS, ...REAL_WORDS, ...REAL_FORMS];
    expect(all.filter((word) => right(`${word} `) !== null)).toEqual([]);
  });
});
