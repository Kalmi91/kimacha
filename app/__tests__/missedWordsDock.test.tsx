// "Practice missed words (beta)": Check and Next are the docked bar above the keyboard, not an inline button in the card.
jest.mock('expo-router', () => ({
  useRouter: () => ({ push: jest.fn(), back: jest.fn() }),
}));

import { fireEvent, render, waitFor, within } from '@testing-library/react-native';
import { ScrollView, StyleSheet } from 'react-native';

import { pcicItemsForLevel, setPcicTarget } from '@/data/pcic';
import { DOCK_RESERVE } from '@/components/learn/DockedAction';
import { getDb } from '@/lib/database';
import { MISSED_GAME_ID, resetMissedSeedCache } from '@/lib/missedWords';
import { ThemeProvider } from '@/lib/ThemeContext';
import MissedWordsScreen from '../missed-words';

jest.setTimeout(30000);

const word = pcicItemsForLevel('A1').find((i) => i.kind === 'word' && i.es && i.en)!;

describe('missed-words screen: docked Check / Next', () => {
  beforeEach(async () => {
    setPcicTarget('es');
    await getDb().setOnboarding('en', 'es');
    resetMissedSeedCache();
    const db = getDb();
    await db.resetGameProgress(MISSED_GAME_ID);
    await db.setGameProgress(MISSED_GAME_ID, '__seeded', 'done');
    await db.setGameProgress(MISSED_GAME_ID, word.id, 'active', { misses: 2, streak: 0 });
  });

  it('the Check sits in the dock, outside the scroll card, and the scroll content reserves the dock height', async () => {
    const view = render(<ThemeProvider><MissedWordsScreen /></ThemeProvider>);
    const check = await view.findByTestId('missed-words-check');
    expect(within(view.getByTestId('learn-dock')).getByTestId('missed-words-check')).toBeTruthy();
    expect(within(view.getByTestId('missed-words-card')).queryByTestId('missed-words-check')).toBeNull();
    expect(check).toBeTruthy();
    const scroll = view.UNSAFE_getByType(ScrollView);
    expect(StyleSheet.flatten(scroll.props.contentContainerStyle).paddingBottom).toBeGreaterThanOrEqual(DOCK_RESERVE);
  });

  it('after Check the same dock shows Next', async () => {
    const view = render(<ThemeProvider><MissedWordsScreen /></ThemeProvider>);
    fireEvent.changeText(await view.findByTestId('missed-words-input'), 'zzz');
    fireEvent.press(view.getByTestId('missed-words-check'));
    const next = await view.findByTestId('missed-words-next');
    await waitFor(() => expect(within(view.getByTestId('learn-dock')).getByTestId('missed-words-next')).toBeTruthy());
    expect(within(view.getByTestId('missed-words-card')).queryByTestId('missed-words-next')).toBeNull();
    expect(next).toBeTruthy();
  });
});
