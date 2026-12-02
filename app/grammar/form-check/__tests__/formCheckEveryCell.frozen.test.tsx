// Regression guard (2026-12-02): every "Check the forms" lesson (Spanish Preterite irregular, English Past Simple
// irregular) is played on the screen to the end, cell by cell, with the right form typed the ways a learner types it
// (exact, Capitalized, decomposed accents, spaces around), under both settings of the accent switch. EACH cell must be
// graded right and the round must end with a full score. Until now CI played the first 15 cells of one lesson. A red
// case here is a right answer the form check rejects.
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
let mockTopic = 'indefinido-irregular';
jest.mock('expo-router', () => ({
  useRouter: () => ({ back: jest.fn(), push: jest.fn(), replace: jest.fn() }),
  usePathname: () => '/grammar',
  useFocusEffect: (cb: () => void) => {
    const { useEffect } = require('react');
    useEffect(cb, [cb]);
  },
  useLocalSearchParams: () => ({ topic: mockTopic }),
}));

import { fireEvent, render, screen } from '@testing-library/react-native';

import FormCheckScreen from '../[topic]';
import { getDb } from '@/lib/database.web';
import { setLanguage } from '@/lib/i18n';
import { formCheckCells, formCheckEnabled, formCheckProgressKey, freshFormCheckState } from '@/lib/grammar/formCheck';
import { GRAMMAR_PROGRESS_KEY, hasLesson, lessonFor } from '@/lib/grammar/syllabus';
import { makeFlush } from '@/test-utils/flush';

jest.setTimeout(120_000);
const flush = makeFlush(3);

const upperFirst = (s: string): string => s.charAt(0).toUpperCase() + s.slice(1);
const CANDIDATES: [string, string][] = [['es', 'indefinido-irregular'], ['en', 'past_simple_irregular'], ['en', 'past-simple-irregular']];
const LESSONS = CANDIDATES.filter(([lang, id]) => formCheckEnabled(id, lang) && hasLesson(lang, id))
  .map(([lang, id]) => ({ lang, id, cells: formCheckCells(lessonFor(lang, id), lang) }))
  .filter((l) => l.cells.length > 0);

function variant(answer: string, n: number): string {
  const all = [answer, upperFirst(answer), answer.normalize('NFD'), `  ${answer}  `];
  return all[n % all.length];
}

async function setUp(lang: string, id: string, cells: { id: string }[], strict: boolean) {
  jest.clearAllMocks();
  setLanguage('en');
  mockTopic = id;
  const db = getDb();
  await db.setStrictAccents(strict);
  await db.setOnboarding(lang === 'es' ? 'en' : 'es', lang as never);
  (db as any).__setLevelForTest('A1');
  await db.setGameProgress(GRAMMAR_PROGRESS_KEY, formCheckProgressKey(id), 'progress', freshFormCheckState(cells));
  const view = render(<FormCheckScreen />);
  await flush(4);
  return view;
}

async function verdict(typed: string): Promise<string> {
  fireEvent.changeText(screen.getByTestId('formcheck-input'), typed);
  fireEvent.press(screen.getByTestId('formcheck-check'));
  await flush();
  const result = String(screen.getByTestId('formcheck-result').props.children);
  fireEvent.press(screen.getByTestId('formcheck-check'));
  await flush();
  return result;
}

describe('form check screen: every lesson played to the end (frozen)', () => {
  it('finds the form-check lessons (Spanish Preterite irregular at least)', () => {
    expect(LESSONS.some((l) => l.lang === 'es' && l.id === 'indefinido-irregular')).toBe(true);
  });

  describe.each([false, true])('strict accents %s', (strict) => {
    it.each(LESSONS.map((l) => [`${l.lang} ${l.id}`, l] as const))('%s: every cell is graded right, full score at the end', async (_name, lesson) => {
      await setUp(lesson.lang, lesson.id, lesson.cells, strict);
      const bad: string[] = [];
      for (const [i, cell] of lesson.cells.entries()) {
        const typed = variant(cell.answer, i + (strict ? 1 : 0));
        const result = await verdict(typed);
        if (!result.startsWith('✓')) bad.push(`${cell.id} typed=<${typed}> expected=<${cell.answer}>`);
      }
      expect(bad).toEqual([]);
      expect(screen.queryByTestId('formcheck-start-again')).not.toBeNull();
      expect(String(screen.getAllByTestId('formcheck-progress')[0].props.children)).toBe(`${lesson.cells.length}/${lesson.cells.length}`);
    });
  });
});
