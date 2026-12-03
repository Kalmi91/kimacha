import words from '@/data/biologia/ecologia-1-1.json';
import { BIOLOGY_WORD_COUNT } from './count';

describe('data/biologia/ecologia-1-1.json', () => {
  it('has unique ids, complete entries, eco words first, and matches the generated count', () => {
    expect(words).toHaveLength(BIOLOGY_WORD_COUNT);
    expect(new Set(words.map((w) => w.id)).size).toBe(words.length);
    for (const w of words) {
      expect(w.es && w.hu && w.ej && w.pos).toBeTruthy();
      expect(['eco', 'gen']).toContain(w.tipo);
    }
    const firstGen = words.findIndex((w) => w.tipo === 'gen');
    expect(words.slice(firstGen).every((w) => w.tipo === 'gen')).toBe(true);
  });
});
