// The "Practice missed words (beta)" screen (web/memory db): a wrong answer raises the miss counter, 5 right answers in a row clear the word.
jest.mock('expo-router', () => ({
  useRouter: () => ({ push: jest.fn(), back: jest.fn() }),
}));

import { fireEvent, render, waitFor } from '@testing-library/react-native';

import { PCIC_LEVELS, pcicItemsForLevel, setPcicTarget } from '@/data/pcic';
import { getDb } from '@/lib/database';
import { MISSED_GAME_ID, resetMissedSeedCache } from '@/lib/missedWords';
import { ThemeProvider } from '@/lib/ThemeContext';
import MissedWordsScreen from '../missed-words';

jest.setTimeout(30000);

const word = pcicItemsForLevel('A1').find((i) => i.kind === 'word' && i.es && i.en)!;

const seed = async (misses: number, streak: number) => {
  const db = getDb();
  await db.resetGameProgress(MISSED_GAME_ID);
  await db.setGameProgress(MISSED_GAME_ID, '__seeded', 'done');
  await db.setGameProgress(MISSED_GAME_ID, word.id, 'active', { misses, streak });
};

const open = () => render(<ThemeProvider><MissedWordsScreen /></ThemeProvider>);

describe('missed-words screen', () => {
  beforeEach(async () => {
    setPcicTarget('es');
    await getDb().setOnboarding('en', 'es');
    resetMissedSeedCache();
  });

  it('shows the empty text when nothing is missed', async () => {
    await getDb().resetGameProgress(MISSED_GAME_ID);
    await getDb().setGameProgress(MISSED_GAME_ID, '__seeded', 'done');
    const view = open();
    expect(await view.findByTestId('missed-words-empty')).toBeTruthy();
    expect(view.getByTestId('missed-words-screen')).toBeTruthy();
  });

  it('a wrong answer raises the miss counter and is saved', async () => {
    await seed(2, 3);
    const view = open();
    expect((await view.findByTestId('missed-words-counter')).props.children.join('')).toContain('Missed 2×');
    fireEvent.changeText(view.getByTestId('missed-words-input'), 'zzzzzz');
    fireEvent.press(view.getByTestId('missed-words-check'));
    await waitFor(() => expect(view.getByTestId('missed-words-counter').props.children.join('')).toContain('Missed 3× · Right in a row: 0/5'));
    const row = (await getDb().getGameProgress(MISSED_GAME_ID)).find((r) => r.itemId === word.id);
    expect(row).toMatchObject({ state: 'active', data: { misses: 3, streak: 0 } });
  });

  it('another right word is a free second try: nothing is counted', async () => {
    const bird = PCIC_LEVELS.flatMap((l) => pcicItemsForLevel(l)).find((i) => i.es === 'el pájaro')!;
    const db = getDb();
    await db.resetGameProgress(MISSED_GAME_ID);
    await db.setGameProgress(MISSED_GAME_ID, '__seeded', 'done');
    await db.setGameProgress(MISSED_GAME_ID, bird.id, 'active', { misses: 2, streak: 3 });
    const view = open();
    fireEvent.changeText(await view.findByTestId('missed-words-input'), 'el ave');
    fireEvent.press(view.getByTestId('missed-words-check'));
    expect(await view.findByTestId('learn-other-word')).toHaveTextContent(/el ave/);
    expect(view.queryByTestId('missed-words-result')).toBeNull();
    expect((await db.getGameProgress(MISSED_GAME_ID)).find((r) => r.itemId === bird.id)?.data).toEqual({ misses: 2, streak: 3 });
  });

  it('an article button swaps the article typed by hand, and the new one is graded', async () => {
    const bird = PCIC_LEVELS.flatMap((l) => pcicItemsForLevel(l)).find((i) => i.es === 'el pájaro')!;
    const db = getDb();
    await db.resetGameProgress(MISSED_GAME_ID);
    await db.setGameProgress(MISSED_GAME_ID, '__seeded', 'done');
    await db.setGameProgress(MISSED_GAME_ID, bird.id, 'active', { misses: 2, streak: 3 });
    const view = open();
    fireEvent.changeText(await view.findByTestId('missed-words-input'), 'la pájaro');
    fireEvent.press(view.getByLabelText('el'));
    expect(view.getByTestId('missed-words-input').props.value).toBe('el pájaro');
    fireEvent.press(view.getByTestId('missed-words-check'));
    await waitFor(() => expect(view.getByTestId('missed-words-result')).toBeTruthy());
    expect((await db.getGameProgress(MISSED_GAME_ID)).find((r) => r.itemId === bird.id)?.data).toEqual({ misses: 2, streak: 4 });
  });

  it('5 right answers in a row clear the word', async () => {
    await seed(1, 0);
    const view = open();
    for (let i = 1; i <= 5; i++) {
      await view.findByTestId('missed-words-card');
      fireEvent.changeText(view.getByTestId('missed-words-input'), word.es);
      fireEvent.press(view.getByTestId('missed-words-check'));
      await waitFor(() => expect(view.getByTestId('missed-words-result')).toBeTruthy());
      if (i === 5) expect(view.getByTestId('missed-words-cleared')).toBeTruthy();
      fireEvent.press(view.getByTestId('missed-words-next'));
      if (i < 5) fireEvent.press(await view.findByTestId('missed-words-again'));
    }
    await waitFor(() => expect(view.getByTestId('missed-words-empty')).toBeTruthy());
    const row = (await getDb().getGameProgress(MISSED_GAME_ID)).find((r) => r.itemId === word.id);
    expect(row?.state).toBe('cleared');
  });
});
