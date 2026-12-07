// Owner and web-user feedback of 2026-12-07: tasks that did not say clearly what to do.
//  row 799  indefinido-irregular ii-tr-01: does "hoy" stay? (both ways are right)
//  row 822  conectores-basicos cb-tr-02: which part of the two-part sentence changes?
//  row 805  hu targyrag-f08: the form question names the word, its meaning and what to type
//  row 816  sustantivo-numero word deck: the article is never needed, the card says so
import fs from 'fs';
import path from 'path';

import { isTransformAnswerRight } from '@/lib/grammar/typedAnswer';
import { deckAnswerIsRight, wordCellsForLesson } from '@/lib/grammar/tableDeck';
import { lessonFor } from '@/lib/grammar/syllabus';
import en from '@/lib/i18n/en';
import es from '@/lib/i18n/es';
import de from '@/lib/i18n/de';
import hu from '@/lib/i18n/hu';

const GAMES = path.join(__dirname, '..', '..', '..', 'data', 'games', 'grammar');
const lessonItems = (lang: string, name: string): Record<string, any>[] =>
  JSON.parse(fs.readFileSync(path.join(GAMES, lang, `${name}.json`), 'utf8')).items;

describe('row 799: ii-tr-01 with or without the time word', () => {
  const item = lessonItems('es', 'indefinido-irregular').find((i) => i.id === 'ii-tr-01')!;
  it.each([
    'Hoy tuve mucho trabajo.',
    'Tuve mucho trabajo hoy.',
    'Tuve mucho trabajo.',
    'Yo tuve mucho trabajo.',
  ])('accepts %s', (typed) => {
    expect(isTransformAnswerRight(typed, item as never, true)).toBe(true);
  });
});

describe('row 822: a two-part transform names the part that changes', () => {
  const items = lessonItems('es', 'conectores-basicos');
  it.each(['cb-tr-02', 'cb-tr-03', 'cb-tr-05'])('%s prompt says which part to change', (id) => {
    const it = items.find((i) => i.id === id)!;
    expect(it.prompt.en).toMatch(/\(change only "[^"]+"\)$/);
    expect(it.prompt.es).toMatch(/\(cambia solo «[^»]+»\)$/);
  });
});

describe('row 805: targyrag form questions', () => {
  const forms = lessonItems('hu', 'targyrag').filter((i) => /^targyrag-f\d+$/.test(i.id));
  it('there are the 12 form tasks', () => expect(forms).toHaveLength(12));
  it.each(forms.map((f) => [f.id, f]))('%s names the word with its meaning and says to write the whole word', (_id, f) => {
    expect(f.q.en).toContain(`"${f.verb}" (`);
    expect(f.q.es).toContain(`«${f.verb}» (`);
    expect(f.q.en).toMatch(/Write the whole word\.$/);
    expect(f.q.es).toMatch(/Escribe la palabra completa\.$/);
  });
});

describe('row 816: sustantivo-numero word deck, one rule for article nouns', () => {
  const cards = wordCellsForLesson(lessonFor('es', 'sustantivo-numero'), 'es');
  const ARTICLE = /^(?:el|la|los|las) (\S+)$/i;
  it('the deck has cards with and without an article in the answer', () => {
    expect(cards.some((c) => ARTICLE.test(c.es))).toBe(true);
    expect(cards.some((c) => !ARTICLE.test(c.es))).toBe(true);
  });
  it('every card is right with the bare word, and an article card also with its article', () => {
    for (const c of cards) {
      const bare = ARTICLE.exec(c.es)?.[1] ?? c.es;
      expect({ card: c.es, ok: deckAnswerIsRight(bare, { answer: c.es, word: true }, { strictAccents: true }) }).toEqual({ card: c.es, ok: true });
      expect({ card: c.es, ok: deckAnswerIsRight(c.es, { answer: c.es, word: true }, { strictAccents: true }) }).toEqual({ card: c.es, ok: true });
    }
  });
  it('the card says the article is not needed, in all four UI languages', () => {
    for (const s of [en, es, de, hu]) expect((s as any).tableDeck.wordArticleNote).toBeTruthy();
  });
});
