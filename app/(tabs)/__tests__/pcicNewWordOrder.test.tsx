jest.mock('@/lib/speech', () => require('@/test-utils/mocks').speechMock());
jest.mock('expo-router', () => require('@/test-utils/mocks').focusEffectRouterMock());
jest.mock('@/lib/answerLog', () => jest.requireActual('@/lib/answerLog.web'));
const mockDeck = (level: string) => Array.from({ length: 12 }, (_, i) => ({
  id: `${level.toLowerCase()}-w${i}`, es: `palabra${i}`, en: `word${i}`, kind: 'word', section: 'Test', order: i,
}));
const mockLevels = ['A1', 'A2', 'B1', 'B2', 'C1'];
const mockDecks: Record<string, ReturnType<typeof mockDeck>> = Object.fromEntries(mockLevels.map((l) => [l, mockDeck(l)]));
const mockLevelOf = (id: string) => id.slice(0, 2).toUpperCase();
jest.mock('@/data/pcic', () => ({
  PCIC_LEVELS: ['A1', 'A2', 'B1', 'B2', 'C1'], PCIC_VIEW_LEVELS: ['A1', 'A2', 'B1', 'B2', 'C1'],
  pcicItemsForLevel: (level: string) => mockDecks[level], findPcicItem: (id: string) => mockDecks[mockLevelOf(id)]?.find((i) => i.id === id),
  levelOfItem: (id: string) => mockLevelOf(id), setPcicTarget: () => {},
}));

import { fireEvent, render } from '@testing-library/react-native';
import { getDb } from '@/lib/database';
import type { PcicLevel } from '@/data/pcic';
import { RESUME_GAME_ID } from '@/lib/resumeRoute';
import { sm2NewCard } from '@/lib/sm2';
import { localDateString } from '@/lib/usageStats';
import { makeFlush } from '@/test-utils/flush';
import PcicScreen from '../index';

// Kálmán 2026-12-22: five new words, four missed in a row: the fifth comes next, not the missed ones. The only order, no setting.
const flush = makeFlush(8);
type Screen = ReturnType<typeof render>;
const shown = (screen: Screen) => {
  const hit = screen.queryAllByText(/^word\d+$/);
  return hit.length ? String(hit[0].props.children) : null;
};
let offset = 0;
let nowSpy: jest.SpyInstance;
const realNow = Date.now;
const pressText = async (screen: Screen, text: string | RegExp) => { fireEvent.press(screen.getByText(text)); await flush(); };
const miss = async (screen: Screen, seconds = 5) => {
  await pressText(screen, '✓ Check');
  offset += seconds * 1000;
  await pressText(screen, "Next → Didn't know");
};
const typeRight = async (screen: Screen) => {
  fireEvent.changeText(screen.getByPlaceholderText(/./), shown(screen)!.replace('word', 'palabra'));
  await pressText(screen, '✓ Check');
  await pressText(screen, /^Next →/);
};
const start = async (level: string) => {
  await getDb().setPcicLevel(level as PcicLevel);
  const screen = render(<PcicScreen />);
  await flush();
  return screen;
};

beforeEach(async () => {
  offset = 0;
  nowSpy = jest.spyOn(Date, 'now').mockImplementation(() => realNow() + offset);
  const db = getDb();
  await db.setOnboarding('en', 'es'); await db.resetPcicCards(); await db.resetGameProgress(RESUME_GAME_ID);
  await db.setPcicNewBonus(0, localDateString()); await db.setDailyNewLimit(5); await db.setNoPileUp(true);
  await db.setIntroCard(false); // the A1 intro card has its own tests (pcicIntroCard, introCardSession)
  await db.setTiredButton(false); await db.setMissCap(false); await db.setFatigueDetector(false);
});
afterEach(() => { nowSpy.mockRestore(); });

it.each(mockLevels.flatMap((level) => [[level, 5], [level, 90]] as [string, number][]))(
  'starting on %s, four misses at %i s each: the fifth word is next, then the missed ones in their order', async (level, seconds) => {
    const screen = await start(level);
    const seen: (string | null)[] = [];
    for (let i = 0; i < 4; i++) { seen.push(shown(screen)); await miss(screen, seconds); }
    expect(seen).toEqual(['word0', 'word1', 'word2', 'word3']);
    expect(shown(screen)).toBe('word4');
    await typeRight(screen);
    for (let i = 0; i < 4; i++) { expect(shown(screen)).toBe(`word${i}`); await typeRight(screen); }
    expect(screen.getByTestId('learn-first-day')).toBeTruthy();
  });

it('B1: closing and reopening the app after each miss keeps the order', async () => {
  let screen = await start('B1');
  for (let i = 0; i < 4; i++) {
    expect(shown(screen)).toBe(`word${i}`);
    await miss(screen, 90);
    screen.unmount();
    screen = await start('B1');
  }
  expect(shown(screen)).toBe('word4');
});

it('B1 with due reviews: the reviews come first, then every new word once', async () => {
  for (const i of [10, 11]) {
    await getDb().upsertPcicCard({ ...sm2NewCard(`b1-w${i}`), state: 'review', interval: 3, reps: 3, due: '2026-01-01', lastReview: '2025-12-29', introducedAt: '2025-12-01' });
  }
  const screen = await start('B1');
  expect(['word10', 'word11']).toContain(shown(screen));
  await typeRight(screen);
  expect(['word10', 'word11']).toContain(shown(screen));
  await typeRight(screen);
  for (let i = 0; i < 4; i++) { expect(shown(screen)).toBe(`word${i}`); await miss(screen, 90); }
  expect(shown(screen)).toBe('word4');
});

it('undo brings the missed word back on screen', async () => {
  const screen = await start('B1');
  await miss(screen);
  expect(shown(screen)).toBe('word1');
  fireEvent.press(screen.getByLabelText('Undo'));
  await flush();
  expect(shown(screen)).toBe('word0');
});

it('the missed-card cap still parks a word on its fourth miss', async () => {
  await getDb().setMissCap(true);
  await getDb().setDailyNewLimit(2);
  const screen = await start('B1');
  for (let i = 0; i < 7; i++) { expect(shown(screen)).toBe(`word${i % 2}`); await miss(screen); }
  expect(shown(screen)).toBe('word1');
  await miss(screen);
  expect(screen.getByTestId('learn-first-day')).toBeTruthy();
});
