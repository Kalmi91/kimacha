// Kálmán 2026-12-09: "folyamatosan ugyanazok a szavak jönnek be egy fordulóba, és nem jönnek fel újak". The round was the
// 20 most missed words, so a word missed for the first time never came up while 20 older words had more misses. Now the
// round takes turns between the most missed and the newest misses: the second card is the newest miss.
jest.mock('expo-router', () => ({
  useRouter: () => ({ push: jest.fn(), back: jest.fn() }),
}));

import { fireEvent, render, waitFor } from '@testing-library/react-native';

import { pcicItemsForLevel, setPcicTarget } from '@/data/pcic';
import { getDb } from '@/lib/database';
import { MISSED_GAME_ID, recordWordAnswer, resetMissedSeedCache } from '@/lib/missedWords';
import { ThemeProvider } from '@/lib/ThemeContext';
import MissedWordsScreen from '../missed-words';

jest.setTimeout(30000);

const words = pcicItemsForLevel('A1').filter((i) => i.kind === 'word' && i.es && i.en);
const counter = (view: ReturnType<typeof render>) => view.getByTestId('missed-words-counter').props.children.join('');

describe('missed-words screen: the round', () => {
  beforeEach(async () => {
    setPcicTarget('es');
    await getDb().setOnboarding('en', 'es');
    resetMissedSeedCache();
    const db = getDb();
    await db.resetGameProgress(MISSED_GAME_ID);
    await db.setGameProgress(MISSED_GAME_ID, '__seeded', 'done');
    for (let i = 0; i < 25; i++) await db.setGameProgress(MISSED_GAME_ID, words[i].id, 'active', { misses: 40 - i, streak: 0 });
  });

  it('a word missed for the first time comes up second, even with 25 older words missed more', async () => {
    await recordWordAnswer(words[30].id, false, 'en→es');
    const view = render(<ThemeProvider><MissedWordsScreen /></ThemeProvider>);
    await view.findByTestId('missed-words-counter');
    expect(counter(view)).toContain('Missed 40×');
    fireEvent.changeText(view.getByTestId('missed-words-input'), 'zzzzzz');
    fireEvent.press(view.getByTestId('missed-words-check'));
    fireEvent.press(await view.findByTestId('missed-words-next'));
    await waitFor(() => expect(counter(view)).toContain('Missed 1×'));
  });
});
