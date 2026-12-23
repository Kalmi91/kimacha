// The Grammar tab: Big test card, A1-C1 level buttons (one level selected, its lessons below), the course bar
// "A1–C1 · N%", the selected level's test row; in both skins. Mock pattern: courseBigTest.test.tsx.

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
import { StyleSheet } from 'react-native';

import { getDb } from '@/lib/database.web';
import { bigTestResultKey, bigTestRunKey } from '@/lib/grammar/bigTest';
import { newSmallState, smallKey } from '@/lib/grammar/smallTest';
import { grammarTabLevelKey, hasSmallTest, levelTestRoute } from '@/lib/grammar/levelTestRoute';
import { syllabusForLevel } from '@/lib/grammar/syllabus';
import { loadResumeValue, saveResumeValue } from '@/lib/resumeStore';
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

it('the small-test decision lives in one place: every level has a Small test, an unknown level keeps the level test', () => {
  for (const l of LEVELS) {
    expect(hasSmallTest(l)).toBe(true);
    expect(levelTestRoute(l)).toBe(`/grammar/small-test?level=${l.toLowerCase()}`);
  }
  expect(levelTestRoute('B2')).toBe('/grammar/small-test?level=b2');
  expect(hasSmallTest('C2')).toBe(false);
  expect(levelTestRoute('C2')).toBe('/grammar/level-test?level=C2');
});

describe.each([
  ['neo-brutalist', 'brand'],
  ['classic', 'classic'],
] as const)('grammar tab level buttons (%s list)', (_name, palette) => {
  beforeEach(async () => {
    mockPush.mockClear();
    const db = getDb();
    await db.setOnboarding('en', 'es');
    (db as any).__setLevelForTest('A1');
    await db.setGrammarPalette(palette);
    await saveResumeValue(db, bigTestRunKey(PAIR), null);
    await saveResumeValue(db, bigTestResultKey(PAIR), null);
    await saveResumeValue(db, grammarTabLevelKey(PAIR), null);
  });
  afterAll(async () => {
    const db = getDb();
    await db.setOnboarding('en', 'es');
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
  const selected = (lvl: string) => screen.getByTestId(`grammar-level-${lvl}`).props.accessibilityState?.selected === true;

  // 2026-12-03, Kálmán: "Igen, mind a 7": one test row, the selected level's (it was one row per level).
  it('shows the Big test card, five level buttons, the course bar and the selected level\'s test row only', async () => {
    await open();
    expect(screen.getByTestId('big-test-card')).toBeTruthy();
    for (const l of LEVELS) expect(screen.getByTestId(`grammar-level-${l}`)).toBeTruthy();
    expect(screen.getByTestId('grammar-test-row-A1')).toBeTruthy();
    for (const l of LEVELS.filter((x) => x !== 'A1')) expect(screen.queryByTestId(`grammar-test-row-${l}`)).toBeNull();
    expect(screen.getByTestId('grammar-overall-bar')).toHaveTextContent(/^A1–C1 · \d+%$/);
    expect(screen.queryByTestId('grammar-exam-strip-A1')).toBeNull();
    expect(screen.getByTestId(`grammar-topic-${syllabusForLevel('A1', 'es')[0].id}`)).toBeTruthy();
  });

  it('one button opens the first lesson of the selected level that is not done yet', async () => {
    await open();
    const title = (l: 'A1' | 'B1') => syllabusForLevel(l, 'es')[0].title.en;
    expect(screen.getByTestId('grammar-next-lesson')).toHaveTextContent(`Next lesson: ${title('A1')}`);
    fireEvent.press(screen.getByTestId('grammar-level-B1'));
    expect(screen.getByTestId('grammar-next-lesson')).toHaveTextContent(`Next lesson: ${title('B1')}`);
    fireEvent.press(screen.getByTestId('grammar-next-lesson'));
    expect(mockPush).toHaveBeenCalledWith(`/grammar/${syllabusForLevel('B1', 'es')[0].id}`);
  });

  it('the A1 test row carries a Continue mark only while a Small test round is saved and unfinished', async () => {
    const key = smallKey(PAIR, 'A1');
    await open();
    expect(screen.queryByTestId('grammar-test-row-resume-A1')).toBeNull();
    screen.unmount();
    const run = { round: 1, seed: 1, phase: 'learn', topics: [{ id: 'x', isNew: true }], topicRuns: { x: {} }, answers: [], pending: [], current: null, stopTopic: null, mini: null };
    await saveResumeValue(getDb(), key, { ...newSmallState(), run });
    await open();
    expect(screen.getByTestId('grammar-test-row-resume-A1')).toHaveTextContent('Continue');
    expect(screen.queryByTestId('grammar-test-row-resume-A2')).toBeNull();
    fireEvent.press(screen.getByTestId('grammar-test-row-A1'));
    expect(mockPush).toHaveBeenCalledWith(levelTestRoute('A1'));
    await saveResumeValue(getDb(), key, null);
  });

  // 2026-12-03, Kálmán: "Igen, mind a 7": the level's row shows once its level button is pressed.
  it.each(['A2', 'B1', 'B2', 'C1'])('the %s test row starts the Small test and carries its own Continue mark', async (lvl) => {
    const key = smallKey(PAIR, lvl);
    await open();
    fireEvent.press(screen.getByTestId(`grammar-level-${lvl}`));
    await flush();
    expect(screen.queryByTestId(`grammar-test-row-resume-${lvl}`)).toBeNull();
    screen.unmount();
    const run = { round: 1, seed: 1, phase: 'learn', topics: [{ id: 'x', isNew: true }], topicRuns: { x: {} }, answers: [], pending: [], current: null, stopTopic: null, mini: null };
    await saveResumeValue(getDb(), key, { ...newSmallState(), run });
    await open();
    expect(screen.getByTestId(`grammar-test-row-resume-${lvl}`)).toHaveTextContent('Continue');
    for (const other of LEVELS.filter((l) => l !== lvl)) expect(screen.queryByTestId(`grammar-test-row-resume-${other}`)).toBeNull();
    fireEvent.press(screen.getByTestId(`grammar-test-row-${lvl}`));
    expect(mockPush).toHaveBeenCalledWith(`/grammar/small-test?level=${lvl.toLowerCase()}`);
    await saveResumeValue(getDb(), key, null);
  });

  it('one level at a time: pressing a level button shows its lessons and hides the other level\'s', async () => {
    await open();
    const a1 = syllabusForLevel('A1', 'es')[0].id;
    const a2 = syllabusForLevel('A2', 'es')[0].id;
    expect(selected('A1')).toBe(true);
    expect(selected('A2')).toBe(false);
    expect(screen.queryByTestId(`grammar-topic-${a2}`)).toBeNull();
    fireEvent.press(screen.getByTestId('grammar-level-A2'));
    await flush();
    expect(selected('A2')).toBe(true);
    expect(selected('A1')).toBe(false);
    expect(screen.getByTestId(`grammar-topic-${a2}`)).toBeTruthy();
    expect(screen.queryByTestId(`grammar-topic-${a1}`)).toBeNull();
    // pressing the selected level again keeps it selected (no empty tab)
    fireEvent.press(screen.getByTestId('grammar-level-A2'));
    await flush();
    expect(selected('A2')).toBe(true);
  });

  // 2026-12-03, Kálmán: "Igen, mind a 7": the bar on top is the course bar "A1–C1 · N%", it no longer names the level.
  it('the default is the level of the last Big test; its test row is the one shown', async () => {
    await saveResumeValue(getDb(), bigTestResultKey(PAIR), storedResult('B1'));
    await open();
    expect(selected('B1')).toBe(true);
    expect(screen.getByTestId('grammar-test-row-B1')).toBeTruthy();
    expect(screen.getByTestId('grammar-overall-bar')).toHaveTextContent(/^A1–C1 · \d+%$/);
  });

  it('the choice is saved and wins over the Big test level after leaving and reopening the tab', async () => {
    await saveResumeValue(getDb(), bigTestResultKey(PAIR), storedResult('B1'));
    await open();
    fireEvent.press(screen.getByTestId('grammar-level-A2'));
    await flush();
    expect(await loadResumeValue(getDb(), grammarTabLevelKey(PAIR))).toBe('A2');
    screen.unmount();
    await open();
    expect(selected('A2')).toBe(true);
    expect(selected('B1')).toBe(false);
  });

  it('a damaged saved choice falls back to the default', async () => {
    await saveResumeValue(getDb(), grammarTabLevelKey(PAIR), 'Z9');
    await open();
    expect(selected('A1')).toBe(true);
  });

  // 2026-12-03, Kálmán: "Igen, mind a 7": the old level-test button left the tab.
  it('every level\'s test row starts the Small test of its level', async () => {
    await open();
    for (const l of LEVELS) {
      fireEvent.press(screen.getByTestId(`grammar-level-${l}`));
      await flush();
      fireEvent.press(screen.getByTestId(`grammar-test-row-${l}`));
      expect(mockPush).toHaveBeenLastCalledWith(`/grammar/small-test?level=${l.toLowerCase()}`);
    }
  });

  it('a test row reads "A1 topic test N%" and is a named button', async () => {
    await open();
    const row = screen.getByTestId('grammar-test-row-A1');
    expect(row).toHaveTextContent(/A1 topic test \d+%/);
    expect(row.props.accessibilityRole).toBe('button');
    expect(row.props.accessibilityLabel).toMatch(/A1 topic test/);
  });

  it('level buttons and test rows are at least tap-target sized', async () => {
    await open();
    for (const id of ['grammar-level-A1', 'grammar-test-row-A1']) {
      expect(StyleSheet.flatten(screen.getByTestId(id).props.style).minHeight).toBeGreaterThanOrEqual(44);
    }
  });
});
