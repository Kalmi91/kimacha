// row 831: the pure helpers behind a marked example's verb colour and the caption under an oír table.
import lessonJson from '@/data/games/grammar/es/indefinido-irregular.json';
import presenteIrregularJson from '@/data/games/grammar/es/presente-irregular.json';
import type { LessonBlock, LessonV2 } from '@/lib/grammar/lessonTypes';
import { formColumnsOf } from '../formTable';
import { markedWord } from '../markedParts';
import { isConjugationTable, isVerbTable } from '../tableShape';
import { tableCellsForLesson } from '../tableDeck';
import type { GrammarTopicData } from '@/lib/games/content';

const lesson = lessonJson as unknown as LessonV2;
const tableOf = (json: unknown, id: string) =>
  (json as LessonV2).body.find((b) => b.kind === 'table' && b.id === id) as Extract<LessonBlock, { kind: 'table' }>;

describe('markedWord', () => {
  it.each([
    ['S[i]guió el camino.', 'siguió'],
    ['¿O[í]ste la canción?', 'oíste'],
    ['El vaso se ca[y]ó.', 'cayó'],
    ['Cre[í]mos la historia.', 'creímos'],
    ['se desp[i]dieron', 'despidieron'],
  ])('%s -> %s', (mark, word) => {
    expect(markedWord(mark)).toBe(word);
  });

  it('is undefined when nothing is marked', () => {
    expect(markedWord('Siguió el camino.')).toBeUndefined();
  });
});

describe('formColumnsOf', () => {
  const columns = formColumnsOf(lesson.body, 'en', 'es');

  it('gives every form its column in its own table', () => {
    expect(columns.get('pidió')).toBe(0);
    expect(columns.get('durmió')).toBe(1);
    expect(columns.get('siguió')).toBe(3);
    expect(columns.get('oyeron')).toBe(2);
    expect(columns.get('creímos')).toBe(1);
    expect(columns.get('cayó')).toBe(3);
  });

  it('knows a word of a form of two words', () => {
    expect(columns.get('despidieron')).toBe(2);
  });

  it('knows no word outside the tables', () => {
    expect(columns.get('camino')).toBeUndefined();
  });
});

describe('isVerbTable', () => {
  it('counts oír as a verb, and isConjugationTable agrees since -ír is an infinitive', () => {
    const t = tableOf(lessonJson, 'ind-cr-i-y');
    expect(isConjugationTable(t.header, t.rows)).toBe(true);
    expect(isVerbTable(t.header, t.rows)).toBe(true);
  });

  it('also holds for the -igo table with oír in the present', () => {
    const t = tableOf(presenteIrregularJson, 'presente-irregular-igo');
    expect(isVerbTable(t.header, t.rows)).toBe(true);
    expect(isConjugationTable(t.header, t.rows)).toBe(true);
  });

  it('puts the -igo table cells, oír included, into the table deck', () => {
    const answers = tableCellsForLesson(presenteIrregularJson as unknown as GrammarTopicData).map((c) => c.answer);
    expect(answers).toEqual(expect.arrayContaining(['traigo', 'caigo', 'oigo', 'oyes', 'oímos', 'oyen']));
  });

  it('agrees with isConjugationTable on a table of -ar/-er/-ir verbs', () => {
    const t = tableOf(lessonJson, 'ind-cr-e-i');
    expect(isVerbTable(t.header, t.rows)).toBe(true);
    expect(isConjugationTable(t.header, t.rows)).toBe(true);
  });

  it('is false for a header that is not a verb, or rows that are not persons', () => {
    const person = { en: 'Person', es: 'Persona' };
    expect(isVerbTable([person, { en: 'ir a + infinitivo', es: 'ir a + infinitivo' }], [['yo', 'voy a comer']])).toBe(false);
    expect(isVerbTable([person, { en: 'papír', es: 'papír' }], [['a', 'papírt']])).toBe(false);
  });
});
