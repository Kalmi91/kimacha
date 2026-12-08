jest.mock('@/lib/speech', () => require('@/test-utils/mocks').speechMock());
jest.mock('expo-router', () => ({
  useRouter: () => ({ back: jest.fn(), push: jest.fn() }),
  useLocalSearchParams: () => ({ topic: 'past_simple_irregular' }),
  useFocusEffect: (callback: () => void) => {
    const React = require('react');
    React.useEffect(callback, [callback]);
  },
}));

import { fireEvent, render, screen } from '@testing-library/react-native';
import { getDb } from '@/lib/database.web';
import { GRAMMAR_PROGRESS_KEY, lessonFor } from '@/lib/grammar/syllabus';
import { formCheckCells, formCheckProgressKey, freshFormCheckState } from '@/lib/grammar/formCheck';
import { setLanguage } from '@/lib/i18n';
import FormCheckScreen from '../form-check/[topic]';
import { makeFlush } from '@/test-utils/flush';

const flush = makeFlush(5);
const topicId = 'past_simple_irregular';
const cells = formCheckCells(lessonFor('en', topicId), 'en');

beforeEach(async () => {
  setLanguage('en');
  await getDb().setOnboarding('es', 'en');
  await getDb().setGameProgress(GRAMMAR_PROGRESS_KEY, formCheckProgressKey(topicId), 'progress', freshFormCheckState(cells));
});

async function submit(typed: string) {
  fireEvent.changeText(screen.getByTestId('formcheck-input'), typed);
  fireEvent.press(screen.getByTestId('formcheck-check'));
  await flush();
}

it('a right answer shows the shared Correct box', async () => {
  render(<FormCheckScreen />);
  await flush();
  await submit(cells[0].answer);
  expect(screen.getByText('Correct')).toBeTruthy();
  expect(String(screen.getByTestId('formcheck-result').props.children)).toBe(`✓ ${cells[0].answer}`);
});

it('a wrong answer shows the shared Not quite box once, with the right answer', async () => {
  render(<FormCheckScreen />);
  await flush();
  await submit('zzz');
  expect(screen.getAllByText('Not quite')).toHaveLength(1);
  expect(String(screen.getByTestId('formcheck-result').props.children)).toBe(cells[0].answer);
});
