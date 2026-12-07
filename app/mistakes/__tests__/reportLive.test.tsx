// "My mistakes" report: the live missed-words section, one total number, and the Empty button.

const mockPush = jest.fn();
const mockBack = jest.fn();
const mockFocusCallbacks = new Set<() => void>();
jest.mock('expo-router', () => ({
  useRouter: () => ({ back: mockBack, push: mockPush }),
  // Focus is simulated: every mounted screen runs its callback on mount, and `refocus()` runs them again.
  useFocusEffect: (cb: () => void) => {
    const { useEffect } = require('react');
    useEffect(() => {
      mockFocusCallbacks.add(cb);
      cb();
      return () => {
        mockFocusCallbacks.delete(cb);
      };
    }, [cb]);
  },
}));

import { Alert } from 'react-native';
import { act, fireEvent, render, waitFor } from '@testing-library/react-native';

import { pcicItemsForLevel, setPcicTarget } from '@/data/pcic';
import { getDb } from '@/lib/database';
import { cardsForBatches } from '@/lib/mistakes/deck';
import { validateMistakesPayload } from '@/lib/mistakes/format';
import sample from '@/lib/mistakes/__fixtures__/sample.json';
import { MISSED_GAME_ID, resetMissedSeedCache } from '@/lib/missedWords';
import { sm2NewCard } from '@/lib/sm2';
import { ThemeProvider } from '@/lib/ThemeContext';
import MistakesReportScreen from '../index';
import { makeFlush } from '@/test-utils/flush';

jest.setTimeout(30000);

const flush = makeFlush(3);
const refocus = () => act(async () => {
  mockFocusCallbacks.forEach((cb) => cb());
  await flush();
});

const words = pcicItemsForLevel('A1').filter((i) => i.kind === 'word' && i.es && i.en);
const OTHER_PAIR = 'hu→es';

const batchOf = () => {
  const result = validateMistakesPayload(sample);
  if (!result.ok) throw new Error(result.error);
  return result.batch;
};
const batchCardCount = () => cardsForBatches([batchOf()]).length;

const saveBatch = async () => {
  const batch = batchOf();
  await getDb().saveMistakeBatch(batch.batchId, JSON.stringify(batch), '2026-09-23T10:00:00.000Z');
};

const setMissed = async (itemId: string, misses: number, state = 'active') =>
  getDb().setGameProgress(MISSED_GAME_ID, itemId, state, { misses, streak: 0 });

const open = () => render(<ThemeProvider><MistakesReportScreen /></ThemeProvider>);

// The destructive button of the confirm dialog the screen opens.
const dialog = () => {
  const spy = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
  return {
    spy,
    press: (which: 'destructive' | 'cancel') => {
      const buttons = spy.mock.calls[0][2] ?? [];
      buttons.find((b) => b.style === which)?.onPress?.();
    },
  };
};

describe('Report: live missed words, total, empty', () => {
  beforeEach(async () => {
    jest.restoreAllMocks();
    mockPush.mockClear();
    setPcicTarget('es');
    await getDb().setOnboarding('en', 'es');
    resetMissedSeedCache();
    await getDb().clearMistakes();
    await getDb().resetGameProgress(MISSED_GAME_ID);
    await getDb().setGameProgress(MISSED_GAME_ID, '__seeded', 'done');
    await getDb().setGameProgressFor(OTHER_PAIR, MISSED_GAME_ID, '__seeded', 'done');
  });

  it('1. mistakes-total shows the card count of all batches', async () => {
    await saveBatch();
    const view = open();
    const total = await view.findByTestId('mistakes-total');
    expect(batchCardCount()).toBeGreaterThan(0);
    expect(JSON.stringify(total.props.children)).toContain(String(batchCardCount()));
  });

  it('2. clear, confirmed: both tables are empty, the report shows the empty state, the entry would not render', async () => {
    await saveBatch();
    await getDb().upsertMistakeCard(sm2NewCard(cardsForBatches([batchOf()])[0].cardId));
    const d = dialog();
    const view = open();
    fireEvent.press(await view.findByTestId('mistakes-clear'));
    expect(d.spy).toHaveBeenCalledTimes(1);
    // the question names the number of cards and says it cannot be undone
    expect(String(d.spy.mock.calls[0][1])).toContain(String(batchCardCount()));
    await act(async () => { d.press('destructive'); await flush(); });
    expect(await getDb().getMistakeBatches()).toEqual([]);
    expect(await getDb().getMistakeCards()).toEqual([]);
    await waitFor(() => expect(view.getByText('No mistakes loaded yet.')).toBeTruthy());
    expect(view.queryByTestId('mistakes-clear')).toBeNull();
    expect(view.queryByTestId('mistakes-total')).toBeNull();
  });

  it('3. clear, cancelled: nothing is deleted', async () => {
    await saveBatch();
    await setMissed(words[0].id, 2);
    const d = dialog();
    const view = open();
    fireEvent.press(await view.findByTestId('mistakes-clear'));
    expect(d.spy).toHaveBeenCalledTimes(1);
    await act(async () => { d.press('cancel'); await flush(); });
    expect((await getDb().getMistakeBatches()).length).toBe(1);
    expect((await getDb().getGameProgress(MISSED_GAME_ID)).find((r) => r.itemId === words[0].id)?.state).toBe('active');
    expect(view.getByTestId('mistakes-total')).toBeTruthy();
  });

  it('6. live missed words are the first section, most missed first; a word that left is gone after refocus', async () => {
    await saveBatch();
    await setMissed(words[0].id, 2);
    await setMissed(words[1].id, 5);
    await setMissed(words[2].id, 3);
    const view = open();
    await view.findByTestId('mistakes-live');
    const textOf = (node: any): string => (typeof node === 'string' ? node : (node.children ?? []).map(textOf).join(''));
    const rows = () => view.getAllByTestId('mistakes-live-row').map(textOf);
    expect(rows()).toHaveLength(3);
    expect(rows()[0]).toContain('5');
    expect(rows()[1]).toContain('3');
    expect(rows()[2]).toContain('2');
    // first section: before the first batch card
    const tree = JSON.stringify(view.toJSON());
    expect(tree.indexOf('mistakes-live')).toBeGreaterThan(-1);
    expect(tree.indexOf('mistakes-live')).toBeLessThan(tree.indexOf('mistakes-batch'));

    await setMissed(words[1].id, 5, 'cleared');
    await setMissed(words[3].id, 9);
    await refocus();
    await waitFor(() => expect(view.getAllByTestId('mistakes-live-row')).toHaveLength(3));
    const after = rows();
    expect(after[0]).toContain('9');
    expect(after.join('|')).not.toContain(words[1].es as string);

    fireEvent.press(view.getByTestId('mistakes-live-practice'));
    expect(mockPush).toHaveBeenCalledWith('/missed-words');
  });

  it('6b. at most 30 live rows, then a +N line', async () => {
    for (let i = 0; i < 33; i++) await setMissed(words[i].id, 1 + i);
    const view = open();
    await view.findByTestId('mistakes-live');
    expect(view.getAllByTestId('mistakes-live-row')).toHaveLength(30);
    expect(JSON.stringify(view.getByTestId('mistakes-live-more').props.children)).toContain('+3');
  });

  it('7. mistakes-total = live missed words + batch cards', async () => {
    await saveBatch();
    await setMissed(words[0].id, 2);
    await setMissed(words[1].id, 1);
    const view = open();
    const total = await view.findByTestId('mistakes-total');
    expect(JSON.stringify(total.props.children)).toContain(String(batchCardCount() + 2));
  });

  it('8. clear, confirmed: the live list of the current pair is empty too, another pair is untouched', async () => {
    await saveBatch();
    await setMissed(words[0].id, 2);
    await getDb().setGameProgressFor(OTHER_PAIR, MISSED_GAME_ID, words[1].id, 'active', { misses: 4, streak: 0 });
    const d = dialog();
    const view = open();
    fireEvent.press(await view.findByTestId('mistakes-clear'));
    await act(async () => { d.press('destructive'); await flush(); });
    const own = await getDb().getGameProgress(MISSED_GAME_ID);
    expect(own.filter((r) => r.state === 'active')).toEqual([]);
    const other = await getDb().getGameProgressFor(OTHER_PAIR, MISSED_GAME_ID);
    expect(other.find((r) => r.itemId === words[1].id)).toMatchObject({ state: 'active', data: { misses: 4, streak: 0 } });
    // the list does not come back from the answer history on the next load
    resetMissedSeedCache();
    await refocus();
    expect(view.queryByTestId('mistakes-live-row')).toBeNull();
  });
});

describe('Report: failures, overlapping loads, pair change', () => {
  beforeEach(async () => {
    jest.restoreAllMocks();
    setPcicTarget('es');
    await getDb().setOnboarding('en', 'es');
    resetMissedSeedCache();
    await getDb().clearMistakes();
    await getDb().resetGameProgress(MISSED_GAME_ID);
    await getDb().setGameProgress(MISSED_GAME_ID, '__seeded', 'done');
  });
  afterEach(() => jest.restoreAllMocks());

  it('R3. a failing Empty leaves no unhandled rejection and the screen shows what is stored', async () => {
    await saveBatch();
    const unhandled = jest.fn();
    process.on('unhandledRejection', unhandled);
    jest.spyOn(console, 'warn').mockImplementation(() => {});
    jest.spyOn(getDb(), 'clearMistakes').mockRejectedValueOnce(new Error('db down'));
    const d = dialog();
    const view = open();
    fireEvent.press(await view.findByTestId('mistakes-clear'));
    await act(async () => { d.press('destructive'); await flush(); });
    await new Promise((r) => setTimeout(r, 20));
    process.off('unhandledRejection', unhandled);
    expect(unhandled).not.toHaveBeenCalled();
    expect((await getDb().getMistakeBatches()).length).toBe(1);
    expect(JSON.stringify(view.getByTestId('mistakes-total').props.children)).toContain(String(batchCardCount()));
  });

  it('R3b. a failing load on focus keeps the last good screen', async () => {
    await saveBatch();
    jest.spyOn(console, 'warn').mockImplementation(() => {});
    const view = open();
    await view.findByTestId('mistakes-total');
    jest.spyOn(getDb(), 'getMistakeBatches').mockRejectedValueOnce(new Error('db down'));
    await refocus();
    expect(JSON.stringify(view.getByTestId('mistakes-total').props.children)).toContain(String(batchCardCount()));
  });

  it('R4. an older load that finishes late does not overwrite a newer one', async () => {
    await saveBatch();
    const real = getDb().getMistakeBatches.bind(getDb());
    let release: () => void = () => {};
    const gate = new Promise<void>((r) => { release = r; });
    jest.spyOn(getDb(), 'getMistakeBatches').mockImplementationOnce(async () => {
      const rows = await real();
      await gate; // the first (mount) load returns the old rows only after the newer load is done
      return rows;
    });
    const view = open();
    await flush();
    await getDb().clearMistakes();
    await refocus();
    await waitFor(() => expect(view.getByText('No mistakes loaded yet.')).toBeTruthy());
    await act(async () => { release(); await flush(); });
    expect(view.getByText('No mistakes loaded yet.')).toBeTruthy();
  });

  it('R5. after a language-pair change the report reads and clears the rows of the new pair', async () => {
    await setMissed(words[0].id, 2);
    await getDb().setOnboarding('hu', 'es');
    await getDb().setGameProgress(MISSED_GAME_ID, '__seeded', 'done');
    await setMissed(words[1].id, 4);
    const d = dialog();
    const view = open();
    await view.findByTestId('mistakes-live');
    expect(view.getAllByTestId('mistakes-live-row')).toHaveLength(1);
    fireEvent.press(view.getByTestId('mistakes-clear'));
    await act(async () => { d.press('destructive'); await flush(); });
    await getDb().setOnboarding('en', 'es');
    const old = await getDb().getGameProgress(MISSED_GAME_ID);
    expect(old.find((r) => r.itemId === words[0].id)).toMatchObject({ state: 'active' });
  });
});
