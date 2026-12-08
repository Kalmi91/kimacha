// TestQuestionView with `instant` (small test, level test, LevelPractice, random round practice) keeps the match card's
// own reveal of the right pairs and its Next: only the lesson test's `matchAtOnce` ends a wrong pairing at once.

jest.mock('@/lib/speech', () => require('@/test-utils/mocks').speechMock());

import { fireEvent, render, screen } from '@testing-library/react-native';

import TestQuestionView from '@/components/grammar/TestQuestionView';
import type { LessonTestQuestion } from '@/lib/grammar/lessonTest';
import { ThemeProvider } from '@/lib/ThemeContext';

const q = {
  id: 'm1',
  kind: 'match',
  view: {
    card: 'match',
    pairs: [
      { left: 'comer', right: 'to eat' },
      { left: 'beber', right: 'to drink' },
    ],
  },
  review: { question: 'comer = to eat · beber = to drink', answer: '' },
} as unknown as LessonTestQuestion;

const wrongPairing = () => {
  fireEvent.press(screen.getByTestId('exam-right-1'));
  fireEvent.press(screen.getByTestId('exam-right-0'));
  fireEvent.press(screen.getByTestId('exam-check'));
};

describe('TestQuestionView, match card', () => {
  const show = (props: { matchAtOnce?: boolean }) => {
    const onDone = jest.fn();
    render(
      <ThemeProvider>
        <TestQuestionView q={q} learnedLang="es" strictAccents={false} instant {...props} onDone={onDone} />
      </ThemeProvider>
    );
    return onDone;
  };

  it('instant alone: a wrong pairing shows the card reveal and Next, onDone only on Next', () => {
    const onDone = show({});
    wrongPairing();
    expect(onDone).not.toHaveBeenCalled();
    expect(screen.getAllByTestId('exam-correct-pair')).toHaveLength(2);
    fireEvent.press(screen.getByTestId('exam-next'));
    expect(onDone).toHaveBeenCalledWith(false);
  });

  it('matchAtOnce: a wrong pairing reports at once, no card reveal', () => {
    const onDone = show({ matchAtOnce: true });
    wrongPairing();
    expect(onDone).toHaveBeenCalledWith(false);
    expect(screen.queryByTestId('exam-next')).toBeNull();
  });
});
