// A Hungarian speaker's table cards ask in Hungarian; a German speaker's lesson has no German prompts yet, so those stay English.
jest.mock('expo-speech', () => ({
  speak: jest.fn(),
  stop: jest.fn(),
  getAvailableVoicesAsync: jest.fn(async () => []),
}));
jest.mock('@/lib/speech', () => require('@/test-utils/mocks').speechMock());
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, left: 0, right: 0, bottom: 0 }),
}));
let mockTopic = '';
jest.mock('expo-router', () => ({
  useRouter: () => ({ back: jest.fn(), push: jest.fn(), replace: jest.fn() }),
  useLocalSearchParams: () => ({ topic: mockTopic }),
}));

import { fireEvent, render, screen } from '@testing-library/react-native';

import { getDb } from '@/lib/database.web';
import { GRAMMAR_PROGRESS_KEY } from '@/lib/grammar/syllabus';
import TableDeckScreen from '../[topic]';
import { makeFlush } from '@/test-utils/flush';

const flush = makeFlush(3);

async function open(source: 'hu' | 'de', topic: string) {
  mockTopic = topic;
  const db = getDb();
  await db.setOnboarding(source, 'es');
  await db.resetGameProgress(GRAMMAR_PROGRESS_KEY);
  render(<TableDeckScreen />);
  await flush();
}

it('conjugation table: "én csinálok" instead of "I do", the infinitive still on the hint button', async () => {
  await open('hu', 'presente-irregular');
  expect(screen.getByText('én csinálok')).toBeTruthy();
  expect(screen.queryByText('I do')).toBeNull();
  expect(screen.queryByText('hacer')).toBeNull();
  fireEvent.press(screen.getByTestId('tabledeck-hint'));
  expect(screen.getByText('hacer')).toBeTruthy();
});

it('meaning table: "mi, mit" instead of "what"', async () => {
  await open('hu', 'interrogativos');
  expect(screen.getByText('mi, mit')).toBeTruthy();
});

it('a possessive card has no infinitive chip under its Hungarian prompt', async () => {
  await open('hu', 'posesivos');
  expect(screen.getByText('én · hímnem, egyes szám')).toBeTruthy();
  expect(screen.queryByTestId('tabledeck-infinitive')).toBeNull();
});

it('without a prompt in the learner language the English one stays', async () => {
  await open('de', 'presente-irregular');
  expect(screen.getByText('I do')).toBeTruthy();
});
