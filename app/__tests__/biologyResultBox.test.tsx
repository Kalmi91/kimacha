jest.mock('expo-router', () => ({
  ...require('@/test-utils/mocks').focusEffectRouterMock(),
  useRouter: () => ({ push: jest.fn(), replace: jest.fn(), back: jest.fn() }),
  Redirect: () => null,
}));
jest.mock('@/lib/speech', () => ({
  ...require('@/test-utils/mocks').speechMock(), loadVoices: jest.fn(async () => []), hasVoiceFor: () => true,
}));

import { fireEvent, render, within } from '@testing-library/react-native';
import { getDb } from '@/lib/database';
import { makeFlush } from '@/test-utils/flush';
import words from '@/data/biologia/ecologia-1-1.json';
import { splitMeanings } from '@/lib/biology/match';
import BiologyDeck from '../biology';
const flush = makeFlush(8);

const first = words[0];

it('a right answer shows the shared Correct result box', async () => {
  await getDb().setOnboarding('en', 'es');
  const view = render(<BiologyDeck />);
  await flush();
  fireEvent.press(view.getByText(splitMeanings(first.hu)[0]));
  await flush();
  expect(view.getByTestId('biology-verdict')).toBeTruthy();
  expect(view.getByText('Correct')).toBeTruthy();
});

it('a wrong answer shows the shared Not quite result box and the right answer', async () => {
  await getDb().setOnboarding('en', 'es');
  const view = render(<BiologyDeck />);
  await flush();
  const rightText = splitMeanings(first.hu)[0];
  const wrongIdx = [0, 1, 2, 3].find((i) => !within(view.getByTestId(`biology-option-${i}`)).queryByText(rightText))!;
  fireEvent.press(view.getByTestId(`biology-option-${wrongIdx}`));
  await flush();
  expect(view.getByText('Not quite')).toBeTruthy();
  expect(String(view.getByTestId('biology-verdict').props.children)).toContain(rightText);
});

it('a wrong answer says Not quite once and still shows the right answer', async () => {
  await getDb().setOnboarding('en', 'es');
  const view = render(<BiologyDeck />);
  await flush();
  const rightText = splitMeanings(first.hu)[0];
  const wrongIdx = [0, 1, 2, 3].find((i) => !within(view.getByTestId(`biology-option-${i}`)).queryByText(rightText))!;
  fireEvent.press(view.getByTestId(`biology-option-${wrongIdx}`));
  await flush();
  expect(view.queryAllByText(/Not quite/)).toHaveLength(1);
  expect(String(view.getByTestId('biology-verdict').props.children)).toContain(rightText);
});
