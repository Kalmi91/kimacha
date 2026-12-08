import { fireEvent, render } from '@testing-library/react-native';
import Colors from '@/constants/Colors';
import { setLanguage } from '@/lib/i18n';
import RetypePractice from '../RetypePractice';

beforeEach(() => setLanguage('en'));

function open(typed: string) {
  const view = render(<RetypePractice colors={Colors.light} answerText="vida" target="es" strictAccents={false} sentence={false} />);
  fireEvent.press(view.getByTestId('learn-retype'));
  fireEvent.changeText(view.getByTestId('learn-retype-input'), typed);
  fireEvent(view.getByTestId('learn-retype-input'), 'submitEditing');
  return view;
}

it('a right retype shows the shared Correct box', () => {
  const view = open('vida');
  expect(view.getByTestId('learn-retype-result')).toBeTruthy();
  expect(view.getAllByText('Correct')).toHaveLength(1);
});

it('a wrong retype shows the shared Not quite box once, with the right answer', () => {
  const view = open('vidx');
  expect(view.getAllByText('Not quite')).toHaveLength(1);
  expect(view.getByTestId('learn-retype-result')).toBeTruthy();
  expect(view.getAllByText('vida').length).toBeGreaterThan(0);
});
