// The talk material picker (lib/speech/talk/focus.ts) over a fake database: caps, no overlap, due offset, empty database, read only, seeded order.
import { PCIC_LEVELS, pcicItemsForLevel, setPcicTarget, type PcicLevel } from '@/data/pcic';
import { sm2NewCard, type Sm2Card } from '@/lib/sm2';
import * as missed from '@/lib/missedWords';
import { TALK_CAPS, loadTalkMaterial } from '@/lib/speech/talk/focus';

const DAY = '2026-12-08';

type Rows = { itemId: string; state: string; data: unknown }[];
const WRITERS = ['upsertPcicCard', 'setGameProgress', 'resetGameProgress', 'saveMistakeBatch', 'clearMistakes', 'upsertMistakeCard', 'setSrsDay'] as const;

function fakeDb(over: { cards?: Sm2Card[]; missed?: Rows; batches?: { batchId: string; json: string; importedAt: string }[] } = {}) {
  const writers = Object.fromEntries(WRITERS.map((w) => [w, jest.fn(async () => undefined)]));
  const db = {
    ...writers,
    getPcicCards: async () => over.cards ?? [],
    getNoPileUp: async () => false,
    getSrsDay: async () => null,
    getPcicLevel: async (): Promise<PcicLevel> => 'A1',
    getGameProgress: async (id: string) => (id === 'missed-words' ? (over.missed ?? []) : []),
    getMistakeBatches: async () => over.batches ?? [],
    getMistakeCards: async () => [] as Sm2Card[],
  };
  return { db, writers };
}

// the session hook module (it only exports pcicIntroOrder here) imports expo-router, which jest cannot load
jest.mock('expo-router', () => ({ router: {}, useFocusEffect: () => undefined }));

let mockDb: ReturnType<typeof fakeDb>['db'];
jest.mock('@/lib/database', () => ({ getDb: () => mockDb }));

const words = () => pcicItemsForLevel('A1').filter((i) => (i.kind === 'word' || i.kind === 'phrase') && i.es && i.en);
const card = (id: string, patch: Partial<Sm2Card>): Sm2Card => ({ ...sm2NewCard(id), ...patch });
const review = (id: string, patch: Partial<Sm2Card> = {}): Sm2Card => card(id, { state: 'review', interval: 10, lapses: 0, due: '2026-12-01', lastReview: '2026-12-01', introducedAt: '2026-11-01', ...patch });
const ids = (l: { id: string }[]) => l.map((x) => x.id);

beforeAll(() => setPcicTarget('es', 'en'));
beforeEach(() => { missed.resetMissedSeedCache(); });

describe('loadTalkMaterial', () => {
  it('keeps every list under its cap on a big input', async () => {
    const all = PCIC_LEVELS.flatMap((l) => pcicItemsForLevel(l)).filter((i) => i.kind === 'word' || i.kind === 'phrase');
    const cards = all.slice(0, 500).map((i, n) => (n % 3 === 0 ? review(i.id, { lapses: 3, due: '2026-12-20' }) : review(i.id, { interval: n })));
    const missedRows: Rows = all.slice(0, 100).map((i) => ({ itemId: i.id, state: 'active', data: { misses: 20, streak: 0 } }));
    const { db } = fakeDb({ cards, missed: missedRows });
    mockDb = db;
    const m = await loadTalkMaterial(db, 'es', 'en', 'A1', { day: DAY });
    expect(m.due.length).toBeLessThanOrEqual(TALK_CAPS.due);
    expect(m.hard.length).toBeLessThanOrEqual(TALK_CAPS.hard);
    expect(m.sure.length).toBeLessThanOrEqual(TALK_CAPS.sure);
    expect(m.mistakes.length).toBeLessThanOrEqual(TALK_CAPS.mistakes);
    expect(m.grammar.length).toBeLessThanOrEqual(TALK_CAPS.grammar);
    expect(m.hard.length).toBe(TALK_CAPS.hard);
  });

  it('caps the Hibáim cards at 10', async () => {
    const batch = { batchId: 'b', importedAt: DAY, json: JSON.stringify({
      patterns: [], words: [], wrongWords: [],
      sentences: Array.from({ length: 50 }, (_, i) => ({ id: `s${i}`, en: `en ${i}`, es: `bien ${i}`, wrong: `mal ${i}` })),
    }) };
    const { db } = fakeDb({ batches: [batch] });
    mockDb = db;
    const m = await loadTalkMaterial(db, 'es', 'en', 'A1', { day: DAY });
    expect(m.mistakes.length).toBe(TALK_CAPS.mistakes);
  });

  it('sure does not overlap due or hard', async () => {
    const w = words().slice(0, 120);
    const cards = w.map((i, n) => (n < 30 ? review(i.id, { due: '2026-12-01' }) : n < 40 ? review(i.id, { lapses: 3, due: '2026-12-30' }) : review(i.id, { due: '2026-12-30', interval: 100 - n })));
    const { db } = fakeDb({ cards });
    mockDb = db;
    const m = await loadTalkMaterial(db, 'es', 'en', 'A1', { day: DAY });
    const other = new Set([...ids(m.due), ...ids(m.hard)]);
    expect(m.sure.length).toBeGreaterThan(0);
    expect(m.sure.some((s) => other.has(s.id))).toBe(false);
  });

  it('dueOffset 25 gives the next batch without overlap', async () => {
    const cards = words().slice(0, 80).map((i) => review(i.id, { due: '2026-12-01' }));
    const { db } = fakeDb({ cards });
    mockDb = db;
    const first = await loadTalkMaterial(db, 'es', 'en', 'A1', { day: DAY });
    const next = await loadTalkMaterial(db, 'es', 'en', 'A1', { day: DAY, dueOffset: 25 });
    expect(first.due.length).toBe(25);
    expect(next.due.length).toBeGreaterThan(0);
    expect(ids(next.due).some((id) => ids(first.due).includes(id))).toBe(false);
  });

  it('an empty database gives empty lists and no error', async () => {
    const { db } = fakeDb();
    mockDb = db;
    const m = await loadTalkMaterial(db, 'es', 'en', 'A1', { day: DAY });
    expect([m.sure, m.due, m.hard, m.mistakes]).toEqual([[], [], [], []]);
    expect(m.level).toBe('A1');
  });

  it('calls no writer (R16)', async () => {
    const cards = words().slice(0, 60).map((i, n) => review(i.id, { lapses: n % 4 }));
    const { db, writers } = fakeDb({ cards });
    mockDb = db;
    const record = jest.spyOn(missed, 'recordWordAnswer');
    await loadTalkMaterial(db, 'es', 'en', 'A1', { day: DAY });
    expect(record).not.toHaveBeenCalled();
    for (const w of Object.values(writers)) expect(w).not.toHaveBeenCalled();
    record.mockRestore();
  });

  it('the same day gives the same sure order, another day (typically) another', async () => {
    const cards = words().slice(0, 100).map((i, n) => review(i.id, { due: '2026-12-30', interval: 200 - n }));
    const { db } = fakeDb({ cards });
    mockDb = db;
    const a = await loadTalkMaterial(db, 'es', 'en', 'A1', { day: DAY });
    const b = await loadTalkMaterial(db, 'es', 'en', 'A1', { day: DAY });
    const c = await loadTalkMaterial(db, 'es', 'en', 'A1', { day: '2026-12-09' });
    expect(ids(a.sure)).toEqual(ids(b.sure));
    expect(ids(a.sure)).not.toEqual(ids(c.sure));
  });
});
