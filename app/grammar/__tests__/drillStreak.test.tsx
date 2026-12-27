// A grammar drill counts for the daily streak like a Learn card does (Kálmán 2026-10-19: "minden tanulás számít"):
// the first answered item of the day moves it (the same getDb().updateStreak, once a day), opening the lesson or
// starting the drill does not, a second round the same day adds nothing, and the round-end screen shows the new count.
// Mock pattern: roundEndBrutal.test.tsx, answering: kindPercent.play.test.tsx.

jest.mock('expo-speech', () => ({
  speak: jest.fn(),
  stop: jest.fn(),
  getAvailableVoicesAsync: jest.fn(async () => []),
}));
jest.mock('@/lib/speech', () => require('@/test-utils/mocks').speechMock());
jest.mock('expo-router', () => ({
  useRouter: () => ({ back: jest.fn(), push: jest.fn(), replace: jest.fn() }),
  usePathname: () => '/grammar',
  useFocusEffect: (cb: () => void) => {
    const { useEffect } = require('react');
    useEffect(cb, []);
  },
  useLocalSearchParams: () => ({ topic: 'ser-estar' }),
}));

import { fireEvent, render, screen } from '@testing-library/react-native';

import { getDb } from '@/lib/database.web';
import { GRAMMAR_PROGRESS_KEY } from '@/lib/grammar/syllabus';
import { addDays } from '@/lib/sm2';
import { ThemeProvider } from '@/lib/ThemeContext';
import { localDateString } from '@/lib/usageStats';
import GrammarLessonScreen from '../[topic]';
import { makeFlush } from '@/test-utils/flush';

const flush = makeFlush(3);

// ser-estar's form answers (a pool of 10, a round of 5). The form block is mixed per round, so a "right" answer here may be
// marked wrong; the streak counts every answered item, so no assertion below depends on it.
const FORM_ANSWERS = ['soy', 'estoy', 'eres', 'estás', 'es', 'está', 'somos', 'estamos', 'son', 'están'];

const answerForm = async (i: number, right = true) => {
  fireEvent.changeText(screen.getByTestId('formInput'), right ? FORM_ANSWERS[i] : 'xxx');
  fireEvent.press(screen.getByTestId('formCheck'));
  await flush(1);
  fireEvent.press(screen.getByTestId('grammar-next'));
  await flush(1);
};

const TODAY = localDateString();
const YESTERDAY = addDays(TODAY, -1);

describe('grammar drill: the daily streak', () => {
  beforeEach(async () => {
    const db = getDb();
    await db.setOnboarding('en', 'es');
    (db as any).__setLevelForTest('A1');
    await db.setGrammarPalette('brand');
    // clean slate: the web DB lives in memory between the tests
    for (const suffix of ['best', 'run', 'done']) {
      await db.setGameProgress(GRAMMAR_PROGRESS_KEY, `ser-estar:form:${suffix}`, 'cleared', null);
    }
    (db as any).__setStreakForTest({ current_count: 4, last_date: YESTERDAY, longest_count: 4 });
  });

  it('the first answered item counts the day (opening and starting do not); the round end does not show it; a second round adds nothing', async () => {
    render(<ThemeProvider><GrammarLessonScreen /></ThemeProvider>);
    await flush(4);
    fireEvent.press(screen.getByTestId('grammar-start-form'));
    await flush(1);
    expect(await getDb().getStreak()).toEqual({ current_count: 4, last_date: YESTERDAY, longest_count: 4 });

    await answerForm(0);
    expect(await getDb().getStreak()).toEqual({ current_count: 5, last_date: TODAY, longest_count: 5 });
    for (let i = 1; i < 5; i++) await answerForm(i);
    await flush(2);
    expect(screen.getByTestId('grammar-score')).toBeTruthy();
    expect(screen.queryByText('🔥 5')).toBeNull();

    fireEvent.press(screen.getByTestId('grammar-practice-again'));
    await flush(1);
    await answerForm(0, false);
    expect(await getDb().getStreak()).toEqual({ current_count: 5, last_date: TODAY, longest_count: 5 });
  });

  it('a wrong answer is a done task too (like "Again" on a Learn card)', async () => {
    render(<ThemeProvider><GrammarLessonScreen /></ThemeProvider>);
    await flush(4);
    fireEvent.press(screen.getByTestId('grammar-start-form'));
    await flush(1);
    await answerForm(0, false);
    expect(await getDb().getStreak()).toEqual({ current_count: 5, last_date: TODAY, longest_count: 5 });
  });
});
