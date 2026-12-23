import * as fs from 'fs';
import * as path from 'path';
import { MALETA, CARRO, POZOLE, RECETA, GERENTE, RADIO, TESTAMENTO, HISTORIA_5, listeningItems, listenTitle, listenTeaser, runKeyFor, quizKeyFor } from '@/lib/speech/listening';
import en from '@/lib/i18n/en/learn';
import es from '@/lib/i18n/es/learn';
import de from '@/lib/i18n/de/learn';
import hu from '@/lib/i18n/hu/learn';

const STORIES = [
  { item: MALETA, id: 'es-maleta', level: 'A2', name: 'maleta' },
  { item: CARRO, id: 'es-carro', level: 'B1', name: 'carro' },
  { item: POZOLE, id: 'es-pozole', level: 'B1', name: 'pozole' },
  { item: RECETA, id: 'es-receta', level: 'B2', name: 'receta' },
  { item: GERENTE, id: 'es-gerente', level: 'B2', name: 'gerente' },
  { item: RADIO, id: 'es-radio', level: 'C1', name: 'radio' },
  { item: TESTAMENTO, id: 'es-testamento', level: 'C1', name: 'testamento' },
] as const;
const LANGS = { en, es, de, hu };

describe('Spanish listening stories A2-C1', () => {
  it('follow history 5 in the Spanish list, by level', () => {
    const items = listeningItems('es');
    const at = items.indexOf(HISTORIA_5);
    expect(items.slice(at + 1, at + 8)).toEqual(STORIES.map((s) => s.item));
  });

  it.each(STORIES)('$id has 12 questions with valid answers and its own keys', ({ item, id, level }) => {
    expect(item.id).toBe(id);
    expect(item.level).toBe(level);
    expect(item.pairs).toHaveLength(0);
    const questions = item.questions ?? [];
    expect(questions).toHaveLength(12);
    expect(new Set(questions.map((q) => q.id)).size).toBe(12);
    for (const q of questions) {
      expect(q.options).toHaveLength(3);
      expect(new Set(q.options).size).toBe(3);
      expect([0, 1, 2]).toContain(q.answer);
      if (q.note) for (const lang of Object.keys(LANGS)) expect(q.note[lang]).toBeTruthy();
    }
    expect(questions.some((q) => q.note)).toBe(true);
    expect(runKeyFor(item)).toBe(`speech-listen-run-${id}`);
    expect(quizKeyFor(item)).toBe(`speech-listen-quiz-${id}`);
  });

  it.each(STORIES)('$id has a title and a teaser in the four app languages', ({ id, name }) => {
    for (const learn of Object.values(LANGS)) {
      const sx = learn.speechTab as unknown as Record<string, string>;
      const title = sx[`${name}Title`];
      const teaser = sx[`${name}Teaser`];
      expect(title).toBeTruthy();
      expect(teaser).toBeTruthy();
      expect(listenTitle(id, learn.speechTab)).toBe(title);
      expect(listenTeaser(id, 'es', learn.speechTab)).toBe(teaser);
    }
  });

  it.each(STORIES)('$id has its recording', ({ id }) => {
    expect(fs.existsSync(path.join(__dirname, '../../../assets/listening', `${id}.mp3`))).toBe(true);
  });
});
