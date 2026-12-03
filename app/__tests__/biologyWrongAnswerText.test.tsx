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
import { hungarianAnswer, splitMeanings } from '@/lib/biology/match';
import type { BioWord } from '@/lib/biology/types';
import BiologyDeck from '../biology';
const flush = makeFlush(8);

const first = words[0] as BioWord;

it('a wrong step-1 answer shows the Hungarian meaning, not the Spanish word', async () => {
  await getDb().setOnboarding('en', 'es');
  const view = render(<BiologyDeck />);
  await flush();
  const rightText = splitMeanings(first.hu)[0];
  const wrongIdx = [0, 1, 2, 3].find((i) => !within(view.getByTestId(`biology-option-${i}`)).queryByText(rightText))!;
  fireEvent.press(view.getByTestId(`biology-option-${wrongIdx}`));
  await flush();
  const verdict = String(view.getByTestId('biology-verdict').props.children);
  expect(verdict).toContain(hungarianAnswer(first));
  expect(verdict).not.toContain(first.es);
});
