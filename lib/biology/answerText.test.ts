import { correctAnswerText } from './match';
import type { BioWord } from './types';

const w: BioWord = { id: 'bio-x', es: 'la especie', hu: 'faj; fajta', pos: 'sust', tipo: 'eco', ej: '' };

describe('correctAnswerText: what is shown after a wrong answer', () => {
  it('step 1 (Spanish shown, pick Hungarian): the Hungarian meaning', () => {
    expect(correctAnswerText(w, 1)).toBe('faj, fajta');
  });
  it('step 2 (Spanish shown, type Hungarian): the Hungarian meaning', () => {
    expect(correctAnswerText(w, 2)).toBe('faj, fajta');
  });
  it('step 3 and reviews (Hungarian shown, type Spanish): the Spanish word', () => {
    expect(correctAnswerText(w, 3)).toBe('la especie');
  });
});
