// The round of "Practice missed words" (Kálmán 2026-12-09, option a): the 10 most missed words and the 10 newest misses,
// taking turns, so a word missed for the first time gets into the next round even when more than 20 older words have
// more misses. Before this the round was always the 20 most missed words, and new misses never came up.
import { setPcicTarget, pcicItemsForLevel } from '@/data/pcic';
import { getDb } from '@/lib/database';
import {
  MISSED_GAME_ID, MISSED_ROUND_SIZE, loadMissedWords, pickMissedRound, recordWordAnswer, resetMissedSeedCache, type MissedWord,
} from '../missedWords';

const words = pcicItemsForLevel('A1').filter((i) => i.kind === 'word' && i.es && i.en);
const PAIR = 'en→es';
const mw = (i: number, misses: number, lastMissed?: number): MissedWord =>
  ({ item: words[i], misses, streak: 0, ...(lastMissed !== undefined ? { lastMissed } : {}) });
const id = (i: number) => words[i].id;

describe('pickMissedRound', () => {
  it('takes the 10 most missed and the 10 newest misses, taking turns', () => {
    // As loadMissedWords gives it: most missed first. 25 old words, then 3 new misses with 1 miss each.
    const old = Array.from({ length: 25 }, (_, i) => mw(i, 40 - i));
    const fresh = [mw(25, 1, 3000), mw(26, 1, 1000), mw(27, 1, 2000)];
    const round = pickMissedRound([...old, ...fresh]);
    expect(round).toHaveLength(MISSED_ROUND_SIZE);
    const ids = round.map((w) => w.item.id);
    for (let i = 0; i < 10; i++) expect(ids).toContain(id(i));
    expect(ids.slice(0, 6)).toEqual([id(0), id(25), id(1), id(27), id(2), id(26)]);
  });

  it('a list shorter than a round keeps every word', () => {
    const list = [mw(0, 5), mw(1, 3), mw(2, 1, 500)];
    expect(pickMissedRound(list).map((w) => w.item.id).sort()).toEqual([id(0), id(1), id(2)].sort());
  });
});

describe('stored list (memory db)', () => {
  beforeEach(async () => {
    setPcicTarget('es');
    await getDb().setOnboarding('en', 'es');
    await getDb().resetGameProgress(MISSED_GAME_ID);
    await getDb().setGameProgress(MISSED_GAME_ID, '__seeded', 'done');
    resetMissedSeedCache();
  });

  it('a new miss gets into the round even when 25 older words have more misses', async () => {
    for (let i = 0; i < 25; i++) await getDb().setGameProgress(MISSED_GAME_ID, id(i), 'active', { misses: 40 - i, streak: 0 });
    await recordWordAnswer(id(30), false, PAIR);
    const round = pickMissedRound(await loadMissedWords(PAIR));
    expect(round.map((w) => w.item.id)).toContain(id(30));
  });

  it('a right answer keeps the time of the last miss', async () => {
    await recordWordAnswer(id(0), false, PAIR);
    const missedAt = async () => ((await getDb().getGameProgress(MISSED_GAME_ID)).find((r) => r.itemId === id(0))?.data as { lastMissed?: number })?.lastMissed;
    const first = await missedAt();
    expect(typeof first).toBe('number');
    await recordWordAnswer(id(0), true, PAIR);
    expect(await missedAt()).toBe(first);
  });
});
