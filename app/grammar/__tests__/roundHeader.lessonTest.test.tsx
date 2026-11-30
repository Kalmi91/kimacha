// The lesson test and the level test's practice run have the shared round header (feedback button inside, ✕ as the exit);
// the lesson test's ✕ still asks before leaving "without saving" (the owner's Q8/Q9).
// Mock pattern: lessonTestEntry.test.tsx.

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
  useLocalSearchParams: () => ({ topic: 'presente-regular' }),
}));

import { fireEvent, render, screen, within } from '@testing-library/react-native';

import LevelPractice from '@/components/grammar/LevelPractice';
import { getDb } from '@/lib/database.web';
import { kindBestKey } from '@/lib/grammar/lessonScore';
import { buildLessonTest } from '@/lib/grammar/lessonTest';
import { GRAMMAR_PROGRESS_KEY, lessonFor, scoredKinds } from '@/lib/grammar/syllabus';
import { t } from '@/lib/i18n';
import { ThemeProvider } from '@/lib/ThemeContext';
import { makeFlush } from '@/test-utils/flush';
import GrammarLessonScreen from '../[topic]';

const TOPIC = 'presente-regular';
const flush = makeFlush(4);
const press = async (testID: string) => {
  fireEvent.press(screen.getByTestId(testID));
  await flush();
};

describe.each(['brand', 'classic'] as const)('lesson test and level practice round header (%s palette)', (palette) => {
  beforeEach(async () => {
    jest.clearAllMocks();
    const db = getDb();
    await db.setOnboarding('en', 'es');
    (db as any).__setLevelForTest('A1');
    await db.setGrammarPalette(palette);
    await db.resetGameProgress(GRAMMAR_PROGRESS_KEY);
    for (const kind of scoredKinds(lessonFor('es', TOPIC)!)) {
      await db.setGameProgress(GRAMMAR_PROGRESS_KEY, kindBestKey(TOPIC, kind), 'best', { correct: 6, total: 10 });
    }
  });

  it('lesson test: the round header holds the feedback button and the ✕; the ✕ still asks, keep going stays, leave goes back', async () => {
    const view = render(
      <ThemeProvider>
        <GrammarLessonScreen />
      </ThemeProvider>
    );
    await flush();
    await press('grammar-lesson-start-lessontest');
    const header = screen.getByTestId('round-header');
    expect(within(header).getByTestId('lesson-test-close')).toBeTruthy();
    expect(within(header).getByText('✕')).toBeTruthy();
    expect(within(header).getByLabelText(t().feedback.button)).toBeTruthy();
    expect(screen.queryByText('←')).toBeNull();

    await press('lesson-test-close');
    expect(screen.getByTestId('lesson-test-leave')).toBeTruthy();
    await press('lesson-test-keep-going');
    expect(screen.queryByTestId('lesson-test-leave')).toBeNull();
    expect(screen.getByTestId('lesson-test-counter')).toHaveTextContent('Question 1 / 10');
    await press('lesson-test-close');
    await press('lesson-test-leave');
    expect(screen.queryByTestId('lesson-test-counter')).toBeNull();
    view.unmount();
  });

  it('level practice: the round header holds the feedback button and the ✕, which hands control back', async () => {
    const questions = buildLessonTest(lessonFor('es', TOPIC)!, { seed: 1700000000000, learnedLang: 'es', contentLang: 'en' });
    const onExit = jest.fn();
    const view = render(
      <ThemeProvider>
        <LevelPractice
          missed={questions[0]}
          tasks={questions.slice(1, 4)}
          level="A1"
          userLevel="A1"
          languagePair="en→es"
          learnedLang="es"
          strictAccents={false}
          topicTitle="Presente"
          onRule={jest.fn()}
          onExit={onExit}
        />
      </ThemeProvider>
    );
    await flush();
    const header = screen.getByTestId('round-header');
    expect(within(header).getByTestId('level-practice-close')).toBeTruthy();
    expect(within(header).getByText('✕')).toBeTruthy();
    expect(within(header).getByLabelText(t().feedback.button)).toBeTruthy();
    expect(screen.queryByText('←')).toBeNull();
    await press('level-practice-close');
    expect(onExit).toHaveBeenCalledTimes(1);
    view.unmount();
  });
});
