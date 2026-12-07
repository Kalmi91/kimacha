// clearMistakes(): deletes every row of mistake_batches and mistake_cards, nothing else.
// Web (memory) store here; the native store has its own file, clearMistakesNative.test.ts.

import { getDb } from '../database.web';
import { sm2NewCard } from '../sm2';

describe('clearMistakes (memory db)', () => {
  const db = getDb();

  it('empties the batches and the mistake cards of every pair, keeps the other tables', async () => {
    await db.saveMistakeBatch('2026-09-23-claude', '{"a":1}', '2026-09-23T10:00:00.000Z');
    await db.upsertMistakeCard(sm2NewCard('2026-09-23-claude:w:w1'));
    await db.setGameProgress('missed-words', 'o1', 'active', { misses: 1, streak: 0 });
    await db.setGameProgressFor('hu→es', 'missed-words', 'o2', 'active', { misses: 2, streak: 0 });
    await db.upsertPcicCard(sm2NewCard('o1'));

    await db.clearMistakes();

    expect(await db.getMistakeBatches()).toEqual([]);
    expect(await db.getMistakeCards()).toEqual([]);
    expect((await db.getGameProgress('missed-words')).map((r) => r.itemId)).toEqual(['o1']);
    expect((await db.getGameProgressFor('hu→es', 'missed-words')).map((r) => r.itemId)).toEqual(['o2']);
    expect((await db.getPcicCards()).map((c) => c.itemId)).toEqual(['o1']);
  });

  it('is fine on empty tables', async () => {
    await db.clearMistakes();
    await expect(db.clearMistakes()).resolves.toBeUndefined();
  });
});
