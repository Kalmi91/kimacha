// The first miss on a pair whose "My mistakes" rows were never built from the past counts once: the Learn tab builds
// them before it writes the answer log (lib/learn/usePcicSession.ts). Harness of pcicFatigueDetector.test.tsx.
jest.mock('@/lib/speech', () => require('@/test-utils/mocks').speechMock());
jest.mock('expo-router', () => require('@/test-utils/mocks').focusEffectRouterMock());
jest.mock('@/lib/answerLog', () => jest.requireActual('@/lib/answerLog.web'));
const mockItems = Array.from({ length: 2 }, (_, i) => ({
  id: `a1-w${i}`, es: `palabra${i}`, en: `word${i}`, kind: 'word', section: 'Test', order: i,
}));
jest.mock('@/data/pcic', () => ({
  PCIC_LEVELS: ['A1'], PCIC_VIEW_LEVELS: ['A1'], pcicItemsForLevel: () => mockItems,
  findPcicItem: (id: string) => mockItems.find(i => i.id === id), levelOfItem: () => 'A1', setPcicTarget: () => {},
}));

import { fireEvent, render } from '@testing-library/react-native';
import { getDb } from '@/lib/database';
import { MISSED_GAME_ID, resetMissedSeedCache } from '@/lib/missedWords';
import { RESUME_GAME_ID } from '@/lib/resumeRoute';
import { sm2NewCard } from '@/lib/sm2';
import { localDateString } from '@/lib/usageStats';
import { makeFlush } from '@/test-utils/flush';
import PcicScreen from '../index';

const flush = makeFlush(8);

beforeEach(async () => {
  const saved = new Map<string, string>();
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: {
    getItem: (key: string) => saved.get(key) ?? null, setItem: (key: string, value: string) => saved.set(key, value),
  } });
  const day = localDateString();
  const db = getDb();
  await db.setOnboarding('en', 'es'); await db.resetPcicCards(); await db.resetGameProgress(RESUME_GAME_ID);
  await db.resetGameProgress(MISSED_GAME_ID);
  await db.setPcicLevel('A1'); await db.setPcicNewBonus(0, day);
  await db.setTiredButton(false); await db.setMissCap(false); await db.setFatigueDetector(false);
  for (const [i, item] of mockItems.entries()) await db.upsertPcicCard({ ...sm2NewCard(item.id),
    state: 'review', introducedAt: '2000-01-01', due: i === 0 ? day : '2999-01-01', interval: 1 });
  resetMissedSeedCache();
});

it('one "Didn\'t know" in the Learn tab is one miss', async () => {
  const screen = render(<PcicScreen />); await flush();
  fireEvent.press(screen.getByText('✓ Check')); await flush();
  fireEvent.press(screen.getByText("Next → Didn't know")); await flush();
  const rows = await getDb().getGameProgress(MISSED_GAME_ID);
  expect(rows.find((r) => r.itemId === 'a1-w0')?.data).toMatchObject({ misses: 1, streak: 0 });
});
