import { findPcicItem, setPcicTarget, type PcicItem } from '@/data/pcic';
import { addWord, wordDifferenceNotes } from '../wordDifference';

const card = (id: string): PcicItem => findPcicItem(id)!;
beforeAll(() => setPcicTarget('es', 'en'));

it('gives the note of the card\'s word and of the other word typed before', () => {
  const notes = wordDifferenceNotes(card('o870'), 'es', 'en', ['afuera'], 'fuera');
  expect(notes.map((n) => n.word)).toEqual(['fuera', 'afuera']);
  expect(notes[1].note).toMatch(/only outdoors/);
});

it('explains a listed synonym typed as the answer', () => {
  expect(wordDifferenceNotes(card('o9'), 'es', 'en', [], 'acá').map((n) => n.word)).toEqual(['aquí', 'acá']);
});

it('gives a line to each word of a card with several words', () => {
  const card10 = card('o10');
  const [first, second, third] = wordDifferenceNotes(card10, 'es', 'en', ['alegre'], 'feliz');
  expect([first.word, second.word, third.word]).toEqual(['feliz', 'contento', 'alegre']);
  expect(first.note).not.toMatch(/feliz|:/);
});

it('has nothing to say when only the asked word was typed, for an unknown word, and in a direction with no texts', () => {
  expect(wordDifferenceNotes(card('o870'), 'es', 'en', [], 'fuera')).toEqual([]);
  expect(wordDifferenceNotes(card('o870'), 'es', 'en', ['mesa'], 'fuera')).toEqual([]);
  expect(wordDifferenceNotes(card('o870'), 'es', 'es', ['afuera'], 'fuera')).toEqual([]);
});

it('keeps each typed word once', () => {
  expect(addWord(addWord(addWord([], 'afuera'), 'por fuera'), 'afuera')).toEqual(['afuera', 'por fuera']);
});
