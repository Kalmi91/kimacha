// The lesson test speaks nothing after an answer, so its feedback box has no replay button (level-test-speak).
// Mock pattern: lessonTest.feedback.test.tsx.

jest.mock('expo-speech', () => ({
  speak: jest.fn(),
  stop: jest.fn(),
  getAvailableVoicesAsync: jest.fn(async () => []),
}));
jest.mock('@/lib/speech', () => require('@/test-utils/mocks').speechMock());
jest.mock('@/lib/xpAward', () => ({ ...jest.requireActual('@/lib/xpAward'), awardXpThen: jest.fn() }));
jest.mock('expo-router', () => ({
  useRouter: () => ({ back: jest.fn(), push: jest.fn(), replace: jest.fn() }),
  usePathname: () => '/grammar',
  useFocusEffect: (cb: () => void) => {
    const { useEffect } = require('react');
    useEffect(cb, []);
  },
  useLocalSearchParams: () => ({ topic: 'indefinido-regular' }),
}));

import { fireEvent, render, screen } from '@testing-library/react-native';

import { speak } from '@/lib/speech';
import LessonTest from '@/components/grammar/LessonTest';
import { getDb } from '@/lib/database.web';
import { buildLessonTest } from '@/lib/grammar/lessonTest';
import { lessonFor } from '@/lib/grammar/syllabus';
import { ThemeProvider } from '@/lib/ThemeContext';
import { makeFlush } from '@/test-utils/flush';

jest.setTimeout(60000);

const TOPIC = 'indefinido-regular';
const NOW = 1700000000000;
const flush = makeFlush(4);

it('lesson test: nothing is spoken after an answer and the feedback has no level-test-speak', async () => {
  jest.spyOn(Date, 'now').mockReturnValue(NOW);
  const db = getDb();
  await db.setOnboarding('en', 'es');
  (db as any).__setLevelForTest('A1');
  const lesson = lessonFor('es', TOPIC)!;
  const list = buildLessonTest(lesson, { seed: NOW, learnedLang: 'es', contentLang: 'en' });
  const at = list.findIndex((q) => q.view.card === 'choice');
  expect(at).toBeGreaterThanOrEqual(0);
  render(
    <ThemeProvider>
      <LessonTest lesson={lesson} topicId={TOPIC} learnedLang="es" contentLang="en" level="A1" previous={null} onSave={jest.fn()} onBackToSyllabus={jest.fn()} onLeave={jest.fn()} />
    </ThemeProvider>
  );
  await flush();
  // the questions before the first choice, answered by the match / type cards, are skipped by playing them right
  for (let i = 0; i < at; i++) {
    const w = list[i].view;
    if (w.card === 'type') {
      fireEvent.changeText(screen.getByTestId('exam-input'), w.answer);
      fireEvent.press(screen.getByTestId('exam-check'));
    } else if (w.card === 'match') {
      for (let k = 0; k < w.pairs.length; k++) fireEvent.press(screen.getByTestId(`exam-right-${k}`));
      fireEvent.press(screen.getByTestId('exam-check'));
    } else throw new Error('unexpected card');
    await flush();
    fireEvent.press(screen.getByTestId('level-test-next'));
    await flush();
  }
  const v = list[at].view;
  if (v.card !== 'choice') throw new Error('choice only');
  fireEvent.press(screen.getByTestId(`exam-option-${v.correctIndex}`));
  await flush();
  expect(screen.getByTestId('level-test-feedback-box')).toBeTruthy();
  expect(speak).not.toHaveBeenCalled();
  expect(screen.queryByTestId('level-test-speak')).toBeNull();
  (Date.now as jest.Mock).mockRestore();
});
