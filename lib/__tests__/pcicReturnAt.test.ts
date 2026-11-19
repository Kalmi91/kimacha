import { MemoryDB, MemoryStore } from '@/lib/database.web';
import { applyLearnResume, buildLearnResume } from '@/lib/learnResume';
import { restoreReturnTimers, type QueuedSm2Card } from '@/lib/pcicSession';
import { sm2NewCard, sm2Review, type Sm2Card } from '@/lib/sm2';

// The "again" return time of a missed card is stored with the grade (pcic_cards.return_at), so a process death
// between the grade write and the card-order snapshot does not put the missed card back at the head.

const DAY = '2026-12-10';
const card = (id: string, extra: Partial<Sm2Card> = {}): Sm2Card => ({ ...sm2NewCard(id), ...extra });

describe('restoreReturnTimers', () => {
  it("today's timer is kept and the card waits at the end; an earlier day's timer is dropped", () => {
    const missedToday = card('a', { state: 'learning', lastReview: DAY, returnAt: 5000 });
    const missedBefore = card('b', { state: 'learning', lastReview: '2026-12-09', returnAt: 4000 });
    const plain = card('c');
    const out = restoreReturnTimers([missedToday, missedBefore, plain], DAY) as QueuedSm2Card[];
    expect(out.map((c) => c.itemId)).toEqual(['b', 'c', 'a']);
    expect(out.find((c) => c.itemId === 'a')?.returnAt).toBe(5000);
    expect(out.find((c) => c.itemId === 'b')?.returnAt).toBeUndefined();
  });
});

describe('applyLearnResume with a stale snapshot', () => {
  it('a card with a stored return time that the snapshot does not know is not pulled to the head', () => {
    const saved = buildLearnResume([card('a'), card('b'), card('c')], DAY, 'A1', null);
    const rebuilt: QueuedSm2Card[] = [card('c'), card('a'), { ...card('b'), returnAt: 9000 }];
    const applied = applyLearnResume(rebuilt, saved, DAY, 'A1');
    expect(applied.map((c) => c.itemId)).toEqual(['a', 'c', 'b']);
    expect(applied.find((c) => c.itemId === 'b')?.returnAt).toBe(9000);
  });

  it('a card missed again after the snapshot keeps its later return time, not the older one of the snapshot', () => {
    const saved = buildLearnResume([{ ...card('b'), returnAt: 4000 }, card('a')], DAY, 'A1', null);
    const applied = applyLearnResume([card('a'), { ...card('b'), returnAt: 9000 }], saved, DAY, 'A1');
    expect(applied.map((c) => [c.itemId, c.returnAt])).toEqual([['a', undefined], ['b', 9000]]);
  });

  it('a snapshot written after the grade (a little later time) keeps its order', () => {
    const saved = buildLearnResume([{ ...card('b'), returnAt: 9005 }, card('a')], DAY, 'A1', null);
    const applied = applyLearnResume([card('a'), { ...card('b'), returnAt: 9000 }], saved, DAY, 'A1');
    expect(applied.map((c) => [c.itemId, c.returnAt])).toEqual([['b', 9005], ['a', undefined]]);
  });
});

describe('the web store keeps the return time', () => {
  const missed = (): Sm2Card => ({ ...sm2Review(card('a'), 'again', DAY, DAY), returnAt: 77_000 });

  it('survives a restart (serializeState, restoreState) and stays out of the backup rows', async () => {
    const store = new MemoryStore();
    const db = new MemoryDB(store);
    await db.setOnboarding('en', 'es');
    await db.upsertPcicCard(missed());
    const reopened = new MemoryStore();
    reopened.restoreState(store.serializeState());
    expect((await new MemoryDB(reopened).getPcicCards()).find((c) => c.itemId === 'a')?.returnAt).toBe(77_000);
    const rows = (await db.exportAll()).tables.pcic_cards as Record<string, unknown>[];
    expect(rows.every((r) => !('return_at' in r) && !('returnAt' in r))).toBe(true);
  });

  it('undo after a missed grade leaves no return time behind', async () => {
    const db = new MemoryDB(new MemoryStore());
    await db.setOnboarding('en', 'es');
    const before = card('a');
    await db.upsertPcicCard(missed());
    await db.upsertPcicCard(before);
    expect((await db.getPcicCards()).find((c) => c.itemId === 'a')?.returnAt).toBeUndefined();
  });
});
