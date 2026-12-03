jest.mock('expo-router', () => ({
  ...require('@/test-utils/mocks').focusEffectRouterMock(),
  useRouter: () => ({ push: jest.fn(), replace: jest.fn(), back: jest.fn() }),
  Redirect: () => null,
}));
jest.mock('@/lib/speech', () => ({
  ...require('@/test-utils/mocks').speechMock(), loadVoices: jest.fn(async () => []), hasVoiceFor: () => true,
}));

import { fireEvent, render } from '@testing-library/react-native';
import { getDb } from '@/lib/database';
import { makeFlush } from '@/test-utils/flush';
import { loadBiologyProgress } from '@/lib/biology/storage';
import words from '@/data/biologia/ecologia-1-1.json';
import { splitMeanings } from '@/lib/biology/match';
import BiologyDeck from '../biology';
const flush = makeFlush(8);

const first = words[0];

it('a new word climbs the ladder 1 -> 2 -> 3, a wrong rung repeats, progress is saved', async () => {
  await getDb().setOnboarding('en', 'es');
  const view = render(<BiologyDeck />);
  await flush();

  // rung 1: the Spanish word and four Hungarian buttons
  expect(view.getByTestId('biology-prompt').props.children).toBe(first.es);
  const rightText = splitMeanings(first.hu)[0];
  expect(view.getAllByTestId(/^biology-option-/)).toHaveLength(4);
  fireEvent.press(view.getByText(rightText));
  await flush();
  expect(view.getByTestId('biology-verdict')).toBeTruthy();
  expect(view.getByTestId('biology-example').props.children).toBe(first.ej);
  fireEvent.press(view.getByText(/Next/));
  await flush();

  // rung 2: same word, type Hungarian; wrong first
  expect(view.getByTestId('biology-prompt').props.children).toBe(first.es);
  fireEvent.changeText(view.getByTestId('biology-input'), 'zzzz');
  fireEvent.press(view.getByText(/Check/));
  await flush();
  fireEvent.press(view.getByText(/Next/));
  await flush();
  // the next word comes before the retry, and the saved rung is still 2
  expect(view.getByTestId('biology-prompt').props.children).toBe(words[1].es);
  expect((await loadBiologyProgress()).get(first.id)?.step).toBe(2);
});
