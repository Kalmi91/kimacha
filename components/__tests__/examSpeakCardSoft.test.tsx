// The exam speak card takes the softer rule of the Speak tab's judge: the normal right state, onDone(true).
import { fireEvent, render } from '@testing-library/react-native';

import ExamSpeakCard from '../exam/ExamSpeakCard';

describe('ExamSpeakCard, softer rule', () => {
  it('extra words and digits for number words are right: onDone(true), no wrong feedback', () => {
    const onDone = jest.fn();
    const screen = render(
      <ExamSpeakCard prompt="I am 28." expected="Tengo veintiocho años." mode="translate" targetLang="es" strictAccents={false} onDone={onDone} />,
    );
    fireEvent.changeText(screen.getByTestId('exam-speak-input'), 'pues tengo 28 años');
    fireEvent.press(screen.getByTestId('exam-check'));
    expect(onDone).toHaveBeenCalledWith(true);
    expect(screen.queryByTestId('exam-next')).toBeNull();
    expect(screen.queryByText('Not quite')).toBeNull();
  });
});
