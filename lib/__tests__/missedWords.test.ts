// "Practice missed words (beta)": the pure rules, the history seed and the stored list (memory db).
import { setPcicTarget, pcicItemsForLevel } from '@/data/pcic';
import { getDb } from '@/lib/database';
import { answerLog } from '@/lib/answerLog';
import type { Sm2Card } from '@/lib/sm2';
import {
  CLEAR_STREAK, MISSED_GAME_ID, applyAnswer, ensureSeeded, loadMissedWords, recordWordAnswer, resetMissedSeedCache, restoreWordEntry, seedFromHistory,
} from '../missedWords';

const items = pcicItemsForLevel('A1');
const words = items.filter((i) => i.kind === 'word');
// No sentence ids exist in the test deck: an id the deck does not know is not a word either.
const sentence = { id: 'sentence-not-in-deck' };
const [W1, W2, W3] = words.map((w) => w.id);
const PAIR = 'en→es';
const card = (itemId: string, lapses: number) => ({ itemId, lapses } as Sm2Card);
const log = (itemId: string, knew: boolean, at: number) => ({ at, pair: PAIR, itemId, thinkMs: 1, knew });
const isWord = (id: string) => words.some((w) => w.id === id);

describe('applyAnswer', () => {
  it('a miss adds one and resets the streak', () => {
    expect(applyAnswer(null, false)).toEqual({ misses: 1, streak: 0, state: 'active' });
    expect(applyAnswer({ misses: 2, streak: 3 }, false)).toEqual({ misses: 3, streak: 0, state: 'active' });
  });
  it('a right answer without a row (or with 0 misses) stores nothing', () => {
    expect(applyAnswer(null, true)).toBeNull();
    expect(applyAnswer({ misses: 0, streak: 0 }, true)).toBeNull();
  });
  it('the 5th right answer in a row clears the word', () => {
    let row = applyAnswer(null, false)!;
    for (let i = 1; i < CLEAR_STREAK; i++) {
      row = applyAnswer(row, true)!;
      expect(row.state).toBe('active');
    }
    expect(applyAnswer(row, true)).toEqual({ misses: 1, streak: 5, state: 'cleared' });
  });
  it('a cleared word that is missed again is active with one more miss', () => {
    expect(applyAnswer({ misses: 1, streak: 5 }, false)).toEqual({ misses: 2, streak: 0, state: 'active' });
  });
});

describe('seedFromHistory', () => {
  it('misses = max(lapses, wrong log entries); streak = right answers after the last miss', () => {
    const rows = seedFromHistory(
      [card(W1, 4), card(W2, 0)],
      [log(W1, false, 1), log(W1, true, 2), log(W2, false, 3), log(W2, false, 4), log(W2, true, 5), log(W2, true, 6)],
      isWord,
    );
    expect(rows.get(W1)).toEqual({ misses: 4, streak: 1, state: 'active' });
    expect(rows.get(W2)).toEqual({ misses: 2, streak: 2, state: 'active' });
  });
  it('5 right answers after the last miss seed a cleared row', () => {
    const entries = [log(W1, false, 1), ...[2, 3, 4, 5, 6].map((n) => log(W1, true, n))];
    expect(seedFromHistory([], entries, isWord).get(W1)?.state).toBe('cleared');
  });
  it('lapses without a log count all right log entries as the streak', () => {
    expect(seedFromHistory([card(W1, 2)], [log(W1, true, 1), log(W1, true, 2)], isWord).get(W1)).toEqual({ misses: 2, streak: 2, state: 'active' });
  });
  it('skips sentences and items with 0 misses', () => {
    const rows = seedFromHistory([card(W1, 0), card(sentence.id, 3)], [log(W2, true, 1), log(sentence.id, false, 2)], (id) => id !== sentence.id && isWord(id));
    expect(rows.size).toBe(0);
  });
});

describe('stored list (memory db)', () => {
  beforeEach(async () => {
    setPcicTarget('es');
    await getDb().setOnboarding('en', 'es');
    await getDb().resetGameProgress(MISSED_GAME_ID);
    resetMissedSeedCache();
  });

  it('loadMissedWords sorts by misses desc, then id; clears and sentences drop out', async () => {
    const db = getDb();
    await db.setGameProgress(MISSED_GAME_ID, '__seeded', 'done');
    await db.setGameProgress(MISSED_GAME_ID, W1, 'active', { misses: 2, streak: 0 });
    await db.setGameProgress(MISSED_GAME_ID, W2, 'active', { misses: 7, streak: 1 });
    await db.setGameProgress(MISSED_GAME_ID, W3, 'cleared', { misses: 9, streak: 5 });
    await db.setGameProgress(MISSED_GAME_ID, sentence.id, 'active', { misses: 20, streak: 0 });
    const list = await loadMissedWords(PAIR);
    expect(list.map((w) => [w.item.id, w.misses])).toEqual([[W2, 7], [W1, 2]]);
  });

  it('ensureSeeded seeds once and never overwrites an existing row', async () => {
    const db = getDb();
    await db.upsertPcicCard({ ...(card(W2, 3) as Sm2Card), state: 'review' } as Sm2Card);
    await db.setGameProgress(MISSED_GAME_ID, W1, 'active', { misses: 1, streak: 4 });
    const spy = jest.spyOn(answerLog, 'recent');
    await ensureSeeded(PAIR);
    await ensureSeeded(PAIR);
    expect(spy).toHaveBeenCalledTimes(1);
    spy.mockRestore();
    const stored = await db.getGameProgress(MISSED_GAME_ID);
    expect(stored.find((r) => r.itemId === W1)?.data).toEqual({ misses: 1, streak: 4 });
    expect(stored.find((r) => r.itemId === W2)?.data).toEqual({ misses: 3, streak: 0 });
  });

  it('recordWordAnswer stores a miss, ignores sentences and a restore puts the old row back', async () => {
    await ensureSeeded(PAIR);
    const prev = await recordWordAnswer(W1, false, PAIR);
    expect(prev).toBeNull();
    const ids = async () => (await loadMissedWords(PAIR)).filter((w) => w.item.id === W1).map((w) => w.misses);
    expect(await ids()).toEqual([1]);
    expect(await recordWordAnswer(sentence.id, false, PAIR)).toBeNull();
    await restoreWordEntry(W1, prev);
    expect(await ids()).toEqual([]);
  });
});
