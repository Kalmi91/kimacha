// Answers that reach lib/missedWords.ts at the same time (app/exam.tsx calls recordWordAnswer without waiting).
jest.mock('@/lib/answerLog', () => jest.requireActual('@/lib/answerLog.web'));
import { setPcicTarget, pcicItemsForLevel } from '@/data/pcic';
import { getDb } from '@/lib/database';
import { answerLog } from '@/lib/answerLog';
import { MISSED_GAME_ID, recordWordAnswer, resetMissedSeedCache } from '../missedWords';

const [W1, W2] = pcicItemsForLevel('A1').filter((i) => i.kind === 'word').map((w) => w.id);
const PAIR = 'en→es';
const row = async (id: string) => (await getDb().getGameProgress(MISSED_GAME_ID)).find((r) => r.itemId === id)?.data as { misses: number; streak: number } | undefined;

beforeEach(async () => {
  const saved = new Map<string, string>();
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: {
    getItem: (key: string) => saved.get(key) ?? null, setItem: (key: string, value: string) => saved.set(key, value),
  } });
  setPcicTarget('es');
  await getDb().setOnboarding('en', 'es');
  await getDb().resetGameProgress(MISSED_GAME_ID);
  resetMissedSeedCache();
});

it.failing('two misses of one word recorded at the same time both count', async () => {
  await getDb().setGameProgress(MISSED_GAME_ID, '__seeded', 'done');
  await Promise.all([recordWordAnswer(W1, false, PAIR), recordWordAnswer(W1, false, PAIR)]);
  expect((await row(W1))?.misses).toBe(2);
});

it('two words answered at the same time on a pair not yet seeded both keep their answer', async () => {
  for (const id of [W1, W2]) answerLog.append({ at: 1, pair: PAIR, itemId: id, thinkMs: 1, knew: false });
  expect(answerLog.recent(PAIR)).toHaveLength(2); // the history the seed reads
  await Promise.all([recordWordAnswer(W1, true, PAIR), recordWordAnswer(W2, true, PAIR)]);
  expect(await row(W1)).toMatchObject({ misses: 1, streak: 1 });
  expect(await row(W2)).toMatchObject({ misses: 1, streak: 1 });
});
