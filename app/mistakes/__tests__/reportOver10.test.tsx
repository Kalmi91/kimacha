// "My mistakes" report: only words missed MORE than 10 times, and the whole list (no row cap).

jest.mock('expo-router', () => ({
  useRouter: () => ({ back: jest.fn(), push: jest.fn() }),
  useFocusEffect: (cb: () => void) => {
    const { useEffect } = require('react');
    useEffect(() => { cb(); }, [cb]);
  },
}));

import { fireEvent, render } from '@testing-library/react-native';

import { pcicItemsForLevel, setPcicTarget } from '@/data/pcic';
import { getDb } from '@/lib/database';
import { MISSED_GAME_ID, MISTAKES_MIN_MISSES, resetMissedSeedCache } from '@/lib/missedWords';
import { ThemeProvider } from '@/lib/ThemeContext';
import MistakesReportScreen from '../index';

jest.setTimeout(30000);

const words = pcicItemsForLevel('A1').filter((i) => i.kind === 'word' && i.es && i.en);

const setMissed = async (itemId: string, misses: number, state = 'active') =>
  getDb().setGameProgress(MISSED_GAME_ID, itemId, state, { misses, streak: 0 });

const open = () => render(<ThemeProvider><MistakesReportScreen /></ThemeProvider>);

describe('Report: only words missed more than 10 times, whole list', () => {
  beforeEach(async () => {
    setPcicTarget('es');
    await getDb().setOnboarding('en', 'es');
    resetMissedSeedCache();
    await getDb().clearMistakes();
    await getDb().resetGameProgress(MISSED_GAME_ID);
    await getDb().setGameProgress(MISSED_GAME_ID, '__seeded', 'done');
  });

  it('O1. the threshold is 11 misses (more than 10)', () => {
    expect(MISTAKES_MIN_MISSES).toBe(11);
  });

  it('O2. a word with 10 misses is not listed, a word with 11 is', async () => {
    await setMissed(words[0].id, 10);
    await setMissed(words[1].id, 11);
    const view = open();
    await view.findByTestId('mistakes-live');
    expect(view.getAllByTestId('mistakes-live-row')).toHaveLength(1);
    expect(JSON.stringify(view.getByTestId('mistakes-total').props.children)).toContain('1');
  });

  it('O3. 40 words with more than 10 misses: one screenful first, a button opens the whole list, no +N line', async () => {
    for (let i = 0; i < 40; i++) await setMissed(words[i].id, 11 + i);
    const view = open();
    await view.findByTestId('mistakes-live');
    expect(view.getAllByTestId('mistakes-live-row')).toHaveLength(8);
    expect(view.queryByTestId('mistakes-live-more')).toBeNull();
    fireEvent.press(view.getByTestId('mistakes-live-toggle'));
    expect(view.getAllByTestId('mistakes-live-row')).toHaveLength(40);
    fireEvent.press(view.getByTestId('mistakes-live-toggle'));
    expect(view.getAllByTestId('mistakes-live-row')).toHaveLength(8);
  });

  it('O3b. a short list has no toggle, and each word shows how many of the 5 right rounds it has (FB844)', async () => {
    await getDb().setGameProgress(MISSED_GAME_ID, words[0].id, 'active', { misses: 12, streak: 3 });
    const view = open();
    await view.findByTestId('mistakes-live');
    expect(view.queryByTestId('mistakes-live-toggle')).toBeNull();
    expect(view.getByTestId('mistakes-live-tally').props.accessibilityLabel).toBe('3 of 5 right in a row');
  });

  it('O4. mistakes-total counts only the words over 10 (and a cleared one stays hidden)', async () => {
    await setMissed(words[0].id, 12);
    await setMissed(words[1].id, 30);
    await setMissed(words[2].id, 5);
    await setMissed(words[3].id, 10);
    await setMissed(words[4].id, 20, 'cleared');
    const view = open();
    await view.findByTestId('mistakes-live');
    expect(view.getAllByTestId('mistakes-live-row')).toHaveLength(2);
    expect(JSON.stringify(view.getByTestId('mistakes-total').props.children)).toMatch(/\b2\b/);
    expect(JSON.stringify(view.getByTestId('mistakes-total').props.children)).not.toMatch(/\b[3-5]\b/);
  });
});
