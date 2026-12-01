// The lesson test after a wrong TYPED answer: the learner's own answer, the right one and the differing
// letters marked (feedback row grammar:indefinido-regular:lessontest:q1:ir-tr-03, "what is the mistake here?").
// Mock pattern: roundHeader.lessonTest.test.tsx.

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
  useLocalSearchParams: () => ({ topic: 'indefinido-regular' }),
}));

import { fireEvent, render, screen } from '@testing-library/react-native';
import { StyleSheet } from 'react-native';

import LessonTest from '@/components/grammar/LessonTest';
import { getDb } from '@/lib/database.web';
import { buildLessonTest, type LessonTestQuestion } from '@/lib/grammar/lessonTest';
import { lessonFor } from '@/lib/grammar/syllabus';
import { ThemeProvider } from '@/lib/ThemeContext';
import { makeFlush } from '@/test-utils/flush';

jest.setTimeout(60000);

const TOPIC = 'indefinido-regular';
const NOW = 1700000000000;
const flush = makeFlush(4);
const press = async (testID: string) => {
  fireEvent.press(screen.getByTestId(testID));
  await flush();
};

// answers a question rightly, so the test moves on to the next one
const solveRight = async (q: LessonTestQuestion) => {
  const v = q.view;
  if (v.card === 'choice') {
    await press(`exam-option-${v.correctIndex}`);
  } else if (v.card === 'type') {
    fireEvent.changeText(screen.getByTestId('exam-input'), v.answer);
    await press('exam-check');
  } else if (v.card === 'match') {
    for (let i = 0; i < v.pairs.length; i++) await press(`exam-right-${i}`);
    await press('exam-check');
  } else {
    throw new Error('unexpected card in the indefinido-regular lesson test');
  }
};

// the right answer with one letter changed (an accent alone would be forgiven while accents are not strict)
const oneLetterOff = (answer: string) => {
  const i = answer.search(/[b-df-hj-np-tv-z]/i);
  return answer.slice(0, i) + 'z' + answer.slice(i + 1);
};

describe('lesson test: a wrong typed answer shows where it differs', () => {
  beforeEach(async () => {
    jest.clearAllMocks();
    jest.spyOn(Date, 'now').mockReturnValue(NOW);
    const db = getDb();
    await db.setOnboarding('en', 'es');
    (db as any).__setLevelForTest('A1');
  });
  afterEach(() => (Date.now as jest.Mock).mockRestore());

  it('shows the typed answer, the right answer and the marked letters', async () => {
    const lesson = lessonFor('es', TOPIC)!;
    const qs = buildLessonTest(lesson, { seed: NOW, learnedLang: 'es', contentLang: 'en' });
    const target = qs.findIndex((q) => q.view.card === 'type');
    expect(target).toBeGreaterThanOrEqual(0);
    const tv = qs[target].view;
    if (tv.card !== 'type') throw new Error('unreachable');

    render(
      <ThemeProvider>
        <LessonTest
          lesson={lesson}
          topicId={TOPIC}
          learnedLang="es"
          contentLang="en"
          level="A1"
          previous={null}
          onSave={jest.fn()}
          onBackToSyllabus={jest.fn()}
          onLeave={jest.fn()}
        />
      </ThemeProvider>
    );
    await flush();
    for (let i = 0; i < target; i++) await solveRight(qs[i]);

    const typed = oneLetterOff(tv.answer);
    expect(typed).not.toBe(tv.answer);
    fireEvent.changeText(screen.getByTestId('exam-input'), typed);
    await press('exam-check');

    expect(screen.getByText('Not quite')).toBeTruthy();
    // the learner's own answer
    expect(screen.getByTestId('answer-compare-typed')).toHaveTextContent(typed);
    // the right answer
    expect(screen.getByTestId('answer-compare-correct')).toHaveTextContent(tv.answer);
    // the difference is marked in both rows (shape, not only colour)
    const marked = (id: string, line: 'line-through' | 'underline') =>
      screen
        .getByTestId(id)
        .findAll((n) => StyleSheet.flatten(n.props.style)?.textDecorationLine === line);
    expect(marked('answer-compare-typed', 'line-through').length).toBeGreaterThan(0);
    expect(marked('answer-compare-correct', 'underline').length).toBeGreaterThan(0);
  });
});
