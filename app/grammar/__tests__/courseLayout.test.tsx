// The Grammar tab layout (2026-12-03): course bar, Big test card (top while no result, bottom once stored), level buttons,
// ONE test row (the selected level), search field, lesson list; in both skins. Mock pattern: courseLevelTabs.test.tsx.

jest.mock('expo-speech', () => ({
  speak: jest.fn(),
  stop: jest.fn(),
  getAvailableVoicesAsync: jest.fn(async () => []),
}));
const mockPush = jest.fn();
jest.mock('expo-router', () => ({
  useRouter: () => ({ back: jest.fn(), push: mockPush }),
  usePathname: () => '/grammar',
  useFocusEffect: (cb: () => void) => {
    const { useEffect } = require('react');
    useEffect(cb, []);
  },
}));

import { fireEvent, render, screen } from '@testing-library/react-native';

import type { Level } from '@/data/words';

import { getDb } from '@/lib/database.web';
import { bigTestResultKey, bigTestRunKey } from '@/lib/grammar/bigTest';
import { grammarTabLevelKey, levelTestRoute } from '@/lib/grammar/levelTestRoute';
import { GRAMMAR_PROGRESS_KEY, hasLesson, syllabusForLevel, syllabusLevels } from '@/lib/grammar/syllabus';
import { GRAMMAR_RANDOM_KEY } from '@/lib/grammar/randomRound';
import { saveResumeValue } from '@/lib/resumeStore';
import GrammarSyllabusScreen from '@/app/(tabs)/course';
import { ThemeProvider } from '@/lib/ThemeContext';
import { makeFlush } from '@/test-utils/flush';

const flush = makeFlush(8);
const PAIR = 'en→es';
const LEVELS = ['A1', 'A2', 'B1', 'B2', 'C1'];

const storedResult = (level: string) => ({
  level,
  perLevel: LEVELS.map((l) => ({ level: l, right: 0, total: 9, taken: false })),
  needsPractice: [],
  strong: [],
  at: '2026-11-16T10:00:00.000Z',
});

const evidence = (ok: number, total: number) => ({
  answers: Array.from({ length: total }, (_, i) => ({ id: `q${i}`, kind: 'choice', ok: i < ok, at: '2026-12-01T10:00:00.000Z' })),
});

// every testID of the rendered tree, in tree order
const testIds = (): string[] => {
  const out: string[] = [];
  const walk = (n: any) => {
    if (!n || typeof n === 'string') return;
    if (Array.isArray(n)) return n.forEach(walk);
    if (n.props?.testID) out.push(n.props.testID);
    walk(n.children);
  };
  walk(screen.toJSON());
  return out;
};
const firstIndex = (ids: string[], re: RegExp) => ids.findIndex((i) => re.test(i));
const lastIndex = (ids: string[], re: RegExp) => ids.map((i) => re.test(i)).lastIndexOf(true);

const writtenOf = (level: Level) => syllabusForLevel(level, 'es').filter((tp) => hasLesson('es', tp.id)).map((tp) => tp.id);

describe.each([
  ['neo-brutalist', 'brand'],
  ['classic', 'classic'],
] as const)('grammar tab layout (%s list)', (_name, palette) => {
  beforeEach(async () => {
    mockPush.mockClear();
    const db = getDb();
    await db.setOnboarding('en', 'es');
    (db as any).__setLevelForTest('A1');
    await db.setGrammarPalette(palette);
    await db.resetGameProgress(GRAMMAR_PROGRESS_KEY);
    await db.resetGameProgress(GRAMMAR_RANDOM_KEY);
    await saveResumeValue(db, bigTestRunKey(PAIR), null);
    await saveResumeValue(db, bigTestResultKey(PAIR), null);
    await saveResumeValue(db, grammarTabLevelKey(PAIR), null);
  });
  afterAll(async () => {
    const db = getDb();
    await db.setOnboarding('en', 'es');
    await db.resetGameProgress(GRAMMAR_PROGRESS_KEY);
    await db.resetGameProgress(GRAMMAR_RANDOM_KEY);
    await saveResumeValue(db, bigTestResultKey(PAIR), null);
    await saveResumeValue(db, grammarTabLevelKey(PAIR), null);
  });

  const open = async () => {
    render(
      <ThemeProvider>
        <GrammarSyllabusScreen />
      </ThemeProvider>
    );
    await flush();
  };

  it('order without a Big test result: course bar, Big test card, level buttons, ONE test row, search, lessons', async () => {
    await open();
    const ids = testIds();
    const idx = ['grammar-overall', 'big-test-card', 'grammar-level-buttons', 'grammar-test-row-A1', 'grammar-search-input'].map((id) => ids.indexOf(id));
    expect(idx.every((i) => i >= 0)).toBe(true);
    expect([...idx].sort((a, b) => a - b)).toEqual(idx);
    const firstTopic = firstIndex(ids, /^grammar-topic-/);
    expect(firstTopic).toBeGreaterThan(idx[4]);
    expect(ids.indexOf('big-test-card')).toBeLessThan(firstTopic);
  });

  it('with a stored Big test result the card moves below the lesson list', async () => {
    await saveResumeValue(getDb(), bigTestResultKey(PAIR), storedResult('B1'));
    await open();
    const ids = testIds();
    const card = ids.indexOf('big-test-card');
    expect(card).toBeGreaterThan(lastIndex(ids, /^grammar-topic-/));
    expect(ids.indexOf('grammar-overall')).toBeLessThan(ids.indexOf('grammar-level-buttons'));
    expect(ids.indexOf('grammar-level-buttons')).toBeLessThan(ids.indexOf('grammar-test-row-B1'));
    expect(ids.indexOf('grammar-test-row-B1')).toBeLessThan(ids.indexOf('grammar-search-input'));
    expect(ids.indexOf('grammar-search-input')).toBeLessThan(firstIndex(ids, /^grammar-topic-/));
  });

  it('only the selected level has a test row; another level button switches it', async () => {
    await open();
    expect(testIds().filter((i) => /^grammar-test-row-(A|B|C)\d$/.test(i))).toEqual(['grammar-test-row-A1']);
    fireEvent.press(screen.getByTestId('grammar-level-B2'));
    await flush();
    expect(testIds().filter((i) => /^grammar-test-row-(A|B|C)\d$/.test(i))).toEqual(['grammar-test-row-B2']);
    fireEvent.press(screen.getByTestId('grammar-test-row-B2'));
    expect(mockPush).toHaveBeenLastCalledWith(levelTestRoute('B2'));
  });

  it('the course bar reads "A1–C1 · N%" and the row shows the level average, both max(lesson %, test %) over the written lessons', async () => {
    const [a, b] = writtenOf('A1');
    const db = getDb();
    await db.setGameProgress(GRAMMAR_PROGRESS_KEY, a, 'done', { correct: 10, total: 10 }); // lesson 100%
    await db.setGameProgress(GRAMMAR_RANDOM_KEY, b, 'evidence', evidence(2, 4)); // test 50%
    const all = syllabusLevels('es').flatMap((l) => writtenOf(l)).length;
    await open();
    const first = syllabusLevels('es')[0];
    const last = syllabusLevels('es').slice(-1)[0];
    expect(`${first}–${last}`).toBe('A1–C1');
    expect(screen.getByTestId('grammar-overall-bar')).toHaveTextContent(`A1–C1 · ${Math.round(150 / all)}%`);
    expect(screen.getByTestId('grammar-test-row-A1')).toHaveTextContent(`A1 topic test ${Math.floor(Math.round(150 / writtenOf('A1').length))}%`);
    expect(screen.queryByText(/Your level/)).toBeNull();
  });

  it('removed entries are gone', async () => {
    await open();
    expect(screen.queryByTestId('grammar-random-start')).toBeNull();
    expect(screen.queryByTestId('grammar-tense-drill-start')).toBeNull();
    const ids = testIds();
    for (const re of [/^grammar-level-test-/, /^grammar-exam-round-/, /^grammar-level-standing-/, /^grammar-level-header-/]) {
      expect(ids.filter((i) => re.test(i))).toEqual([]);
    }
  });

  it('no tense drill entry in the German course either', async () => {
    await getDb().setOnboarding('en', 'de');
    await open();
    expect(screen.queryByTestId('grammar-tense-drill-start')).toBeNull();
    await getDb().setOnboarding('en', 'es');
  });

  it('typing in the search hides the course bar, Big test card, level buttons and test row; the field is not remounted', async () => {
    await open();
    const before = screen.getByTestId('grammar-search-input') as any;
    fireEvent.changeText(before, 'pres');
    await flush();
    const ids = testIds();
    for (const re of [/^grammar-overall/, /^big-test-card/, /^grammar-level-buttons$/, /^grammar-test-row-/]) {
      expect(ids.filter((i) => re.test(i))).toEqual([]);
    }
    const after = screen.getByTestId('grammar-search-input') as any;
    const same = before._fiber === after._fiber || before._fiber === after._fiber.alternate;
    expect(same).toBe(true);
    expect(after.props.value).toBe('pres');
  });

  it('the search field is also hidden-card-safe with a stored result: the card stays out while searching', async () => {
    await saveResumeValue(getDb(), bigTestResultKey(PAIR), storedResult('B1'));
    await open();
    fireEvent.changeText(screen.getByTestId('grammar-search-input'), 'pres');
    await flush();
    expect(screen.queryByTestId('big-test-card')).toBeNull();
  });
});
