// Regression guard (2026-12-02): every "Practice the table" deck of the grammar course is played on the screen, cell by
// cell in order, with a right answer typed the ways a learner types it (exact, Capitalized, decomposed accents, with the
// subject pronoun, spaces around), under both settings of the accent switch. EACH cell must be graded right, and the deck
// must reach its completion screen. Kálmán reported "llegué" judged wrong in the 37-cell Preterite regular deck, while CI
// played only 8 cells of 2 decks. A red case here is a right answer the deck screen rejects.
// This file is append-only (CI): add new variants or cases as new lines at the end.
jest.mock('expo-speech', () => ({
  speak: jest.fn(),
  stop: jest.fn(),
  getAvailableVoicesAsync: jest.fn(async () => []),
}));
jest.mock('@/lib/speech', () => require('@/test-utils/mocks').speechMock());
jest.mock('@/lib/ThemeContext', () => ({
  useTheme: () => ({ theme: 'light' }),
}));
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, left: 0, right: 0, bottom: 0 }),
}));
let mockTopic = 'indefinido-regular';
jest.mock('expo-router', () => ({
  useRouter: () => ({ back: jest.fn(), push: jest.fn(), replace: jest.fn() }),
  usePathname: () => '/grammar',
  useFocusEffect: (cb: () => void) => {
    const { useEffect } = require('react');
    useEffect(cb, [cb]);
  },
  useLocalSearchParams: () => ({ topic: mockTopic }),
}));

import { fireEvent, render, screen, within } from '@testing-library/react-native';

import TableDeckScreen from '../[topic]';
import { getDb } from '@/lib/database.web';
import { setLanguage, t } from '@/lib/i18n';
import { GRAMMAR_PROGRESS_KEY, SYLLABUS_LEVELS, hasLesson, lessonFor, syllabusForLevel } from '@/lib/grammar/syllabus';
import { askedTableCellsForLesson, type DeckCell } from '@/lib/grammar/tableDeck';
import { isInfinitive } from '@/lib/grammar/tableShape';
import { makeFlush } from '@/test-utils/flush';

jest.setTimeout(120_000);
const flush = makeFlush(3);

const SUBJECT_PRONOUNS = new Set(['yo', 'tú', 'él', 'ella', 'usted', 'nosotros', 'nosotras', 'ellos', 'ellas', 'ustedes', 'vos']);
const upperFirst = (s: string): string => s.charAt(0).toUpperCase() + s.slice(1);

type Deck = { lang: string; id: string; cells: DeckCell[] };

function allDecks(): Deck[] {
  const decks: Deck[] = [];
  for (const lang of ['es', 'en']) {
    const ids = [...new Set(SYLLABUS_LEVELS.flatMap((l) => syllabusForLevel(l, lang)).map((x) => x.id))].filter((id) => hasLesson(lang, id));
    for (const id of ids) {
      const cells = askedTableCellsForLesson(lessonFor(lang, id), lang);
      if (cells.length > 0) decks.push({ lang, id, cells });
    }
  }
  return decks;
}

const DECKS = allDecks();

function rightVariants(cell: DeckCell, lessonId: string): string[] {
  const out = [cell.answer, upperFirst(cell.answer), cell.answer.normalize('NFD'), `  ${cell.answer}  `];
  const pronoun = cell.person.split('/')[0].trim();
  if (isInfinitive(cell.verb) && SUBJECT_PRONOUNS.has(pronoun) && !lessonId.startsWith('imperativo')) {
    out.push(`${pronoun} ${cell.answer}`, `${upperFirst(pronoun)} ${cell.answer}`);
  }
  return out;
}

describe('table deck screen: every deck played to the end (frozen)', () => {
  it('plays the decks of the grammar course (50 decks on 2026-12-02)', () => {
    expect(DECKS.length).toBeGreaterThanOrEqual(50);
  });

  describe.each([false, true])('strict accents %s', (strict) => {
    it.each(DECKS.map((d) => [`${d.lang} ${d.id}`, d] as const))('%s: every cell is graded right, the deck completes', async (_name, deck) => {
      jest.clearAllMocks();
      setLanguage('en');
      mockTopic = deck.id;
      const db = getDb();
      await db.setStrictAccents(strict);
      await db.setOnboarding(deck.lang === 'es' ? 'en' : 'es', deck.lang as never);
      (db as any).__setLevelForTest('A1');
      await db.setGameProgress(GRAMMAR_PROGRESS_KEY, `${deck.id}:tabledeck`, 'progress', { cells: [], resetCount: 0, shuffled: false });
      render(<TableDeckScreen />);
      await flush(4);
      const bad: string[] = [];
      for (const [i, cell] of deck.cells.entries()) {
        const variants = rightVariants(cell, deck.id);
        const typed = variants[(i + (strict ? 1 : 0)) % variants.length];
        fireEvent.changeText(screen.getByTestId('tabledeck-input'), typed);
        fireEvent.press(screen.getByTestId('learn-docked-action'));
        await flush();
        if (!within(screen.getByTestId('tabledeck-result')).queryByText(t().grammar.correct)) bad.push(`${cell.id} typed=<${typed}> expected=<${cell.answer}>`);
        fireEvent.press(screen.getByTestId('learn-docked-action'));
        await flush();
      }
      expect(bad).toEqual([]);
      expect(screen.queryByTestId('tabledeck-start-again')).not.toBeNull();
    });
  });
});
