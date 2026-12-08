// The Dictation game's typed field takes the focus on every new word (the keyboard opens for each word). Mock pattern:
// app/(tabs)/__tests__/practiceModes.test.tsx.

jest.mock('@/lib/speech', () => require('@/test-utils/mocks').speechMock());
jest.mock('expo-router', () => ({
  useFocusEffect: (cb: () => void) => {
    const { useEffect } = require('react');
    useEffect(cb, []);
  },
  router: { push: jest.fn() },
}));
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, left: 0, right: 0, bottom: 0 }),
}));
jest.mock('@/lib/buildFlavor', () => ({ IS_PLAY_BUILD: false, FEEDBACK_URL: 'https://example.test/feedback' }));

import { act, fireEvent, render } from '@testing-library/react-native';
import { Keyboard, TextInput } from 'react-native';

import { findPcicItem, pcicItemsForLevel, setPcicTarget } from '@/data/pcic';
import { getDb } from '@/lib/database';
import { dictationWord } from '@/lib/practice/dictation';
import { loadSavedGame, saveGame } from '@/lib/practice/gameRound';
import { savePracticeMode } from '@/lib/practice/practiceMode';
import { sm2NewCard } from '@/lib/sm2';
import { ThemeProvider } from '@/lib/ThemeContext';
import PracticeScreen from '../../../app/(tabs)/practice';
import { makeFlush } from '@/test-utils/flush';

jest.setTimeout(60000);

const flush = makeFlush(20);
const focusSpy = jest.spyOn(TextInput.prototype as unknown as { focus: () => void }, 'focus').mockImplementation(() => {});
jest.spyOn(Keyboard, 'isVisible').mockReturnValue(true); // the retry stops once the keyboard is up

it('the dictation field gets the focus on the first word and again on the next word', async () => {
  setPcicTarget('es');
  const items = pcicItemsForLevel('A1').slice(0, 100);
  for (const [i, it] of items.entries()) {
    await getDb().upsertPcicCard({
      ...sm2NewCard(it.id), state: 'review', interval: 4, reps: 2, lastReview: '2000-01-01', introducedAt: '2000-01-01',
      due: i < 9 ? `2000-01-${String(i + 1).padStart(2, '0')}` : '2099-01-01',
    });
  }
  await getDb().setStrictAccents(false);
  await saveGame('dictation', null);
  await savePracticeMode('reading');
  const view = render(<ThemeProvider><PracticeScreen /></ThemeProvider>);
  await flush();
  fireEvent.press(view.getByTestId('practice-mode-dictation'));
  await flush();
  focusSpy.mockClear();
  await act(async () => { await new Promise((r) => setTimeout(r, 300)); });
  expect(focusSpy).toHaveBeenCalledTimes(1);

  const queue = ((await loadSavedGame('dictation'))!.state as { queue: string[] }).queue;
  fireEvent.changeText(view.getByTestId('dictation-input'), dictationWord(findPcicItem(queue[0])!, 'es').say);
  fireEvent.press(view.getByTestId('dictation-check'));
  await flush();
  fireEvent.press(view.getByTestId('dictation-next'));
  await flush();
  await act(async () => { await new Promise((r) => setTimeout(r, 300)); });
  expect(focusSpy.mock.calls.length).toBeGreaterThanOrEqual(2);
  view.unmount();
});
