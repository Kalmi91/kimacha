// Regression guard (2026-12-02): every cell of every "Practice the table" deck, typed the ways a learner types a right
// answer, must be judged right by the deck screen's own checker (deckAnswerIsRight), under both settings of the accent
// switch; and a wrong answer must stay wrong. Kálmán reported "llegué" judged wrong in the 37-cell Preterite regular deck,
// and until now only 8 cells of 2 decks were played in CI. A red case here is a right answer the deck rejects.
// This file is append-only (CI): add new variants or cases as new lines at the end.
import { SYLLABUS_LEVELS, syllabusForLevel, hasLesson, lessonFor } from '@/lib/grammar/syllabus';
import { askedTableCellsForLesson, deckAnswerIsRight, type DeckCell } from '@/lib/grammar/tableDeck';
import { isInfinitive } from '@/lib/grammar/tableShape';

const SUBJECT_PRONOUNS = new Set(['yo', 'tú', 'él', 'ella', 'usted', 'nosotros', 'nosotras', 'ellos', 'ellas', 'ustedes', 'vos']);

type Deck = { lang: string; id: string; cells: DeckCell[] };

// every deck the grammar course can open: the table deck exists for learned Spanish and English (tableCellsForLesson)
function allDecks(): Deck[] {
  const decks: Deck[] = [];
  for (const lang of ['es', 'en']) {
    const ids = [...new Set(SYLLABUS_LEVELS.flatMap((l) => syllabusForLevel(l, lang)).map((t) => t.id))].filter((id) => hasLesson(lang, id));
    for (const id of ids) {
      const cells = askedTableCellsForLesson(lessonFor(lang, id), lang);
      if (cells.length > 0) decks.push({ lang, id, cells });
    }
  }
  return decks;
}

const DECKS = allDecks();
const fold = (s: string): string => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();
const upperFirst = (s: string): string => s.charAt(0).toUpperCase() + s.slice(1);

// the right answer as a learner can type it
function rightVariants(cell: DeckCell, lessonId: string): { label: string; typed: string }[] {
  const out = [
    { label: 'exact', typed: cell.answer },
    { label: 'Capitalized', typed: upperFirst(cell.answer) },
    { label: 'lower case', typed: cell.answer.toLowerCase() },
    { label: 'NFD', typed: cell.answer.normalize('NFD') },
    { label: 'spaces around', typed: `  ${cell.answer}  ` },
  ];
  const pronoun = cell.person.split('/')[0].trim();
  if (isInfinitive(cell.verb) && SUBJECT_PRONOUNS.has(pronoun) && !lessonId.startsWith('imperativo')) {
    out.push({ label: 'with pronoun', typed: `${pronoun} ${cell.answer}` });
    out.push({ label: 'With pronoun', typed: `${upperFirst(pronoun)} ${cell.answer}` });
  }
  return out;
}

describe('table deck: every cell of every deck (frozen)', () => {
  it('finds the decks of the grammar course (48 decks, 760 cells on 2026-12-02)', () => {
    expect(DECKS.length).toBeGreaterThanOrEqual(48);
    expect(DECKS.reduce((n, d) => n + d.cells.length, 0)).toBeGreaterThanOrEqual(760);
  });

  it('the Preterite irregular deck asks "I arrived" = "llegué"', () => {
    const deck = DECKS.find((d) => d.lang === 'es' && d.id === 'indefinido-irregular');
    expect(deck?.cells.find((c) => c.enPrompt === 'I arrived')?.answer).toBe('llegué');
  });

  describe.each(DECKS.map((d) => [`${d.lang} ${d.id}`, d] as const))('%s', (_name, deck) => {
    for (const strict of [false, true]) {
      it(`accepts every right answer variant, strict accents ${strict ? 'on' : 'off'}`, () => {
        const bad: string[] = [];
        for (const cell of deck.cells) {
          for (const v of rightVariants(cell, deck.id)) {
            if (!deckAnswerIsRight(v.typed, cell, { strictAccents: strict, lang: deck.lang })) bad.push(`${cell.id} ${v.label} ${JSON.stringify(v.typed)}`);
          }
        }
        expect(bad).toEqual([]);
      });
    }

    it('accepts the answer typed without accents only when strict accents are off', () => {
      const bad: string[] = [];
      for (const cell of deck.cells) {
        const bare = cell.answer.normalize('NFD').replace(/[̀-ͯ]/g, '').normalize('NFC');
        if (bare === cell.answer.normalize('NFC')) continue;
        if (!deckAnswerIsRight(bare, cell, { strictAccents: false, lang: deck.lang })) bad.push(`${cell.id} strict off rejects ${JSON.stringify(bare)}`);
        if (deckAnswerIsRight(bare, cell, { strictAccents: true, lang: deck.lang })) bad.push(`${cell.id} strict on accepts ${JSON.stringify(bare)}`);
      }
      expect(bad).toEqual([]);
    });

    it('rejects an empty answer and another cell\'s answer', () => {
      const bad: string[] = [];
      for (const [i, cell] of deck.cells.entries()) {
        if (deckAnswerIsRight('', cell, { lang: deck.lang }) || deckAnswerIsRight('   ', cell, { lang: deck.lang })) bad.push(`${cell.id} accepts empty`);
        const other = deck.cells.slice(i + 1).concat(deck.cells.slice(0, i)).find((o) => fold(o.answer) !== fold(cell.answer));
        if (other && deckAnswerIsRight(other.answer, cell, { strictAccents: false, lang: deck.lang })) bad.push(`${cell.id} accepts ${JSON.stringify(other.answer)}`);
      }
      expect(bad).toEqual([]);
    });
  });
});
