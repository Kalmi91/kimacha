jest.mock('@/lib/speech', () => require('@/test-utils/mocks').speechMock());
jest.mock('expo-router', () => require('@/test-utils/mocks').focusEffectRouterMock());
jest.mock('@/lib/answerLog', () => jest.requireActual('@/lib/answerLog.web'));
const mockItems = Array.from({ length: 15 }, (_, i) => ({ id: `a1-w${i}`, es: `palabra${i}`, en: `word${i}`, kind: 'word', section: 'Test', order: i }));
const mockUpper = { ...mockItems[0], id: 'b1-upper' };
jest.mock('@/data/pcic', () => ({
  PCIC_LEVELS: ['A1', 'B1'], PCIC_VIEW_LEVELS: ['A1', 'B1'],
  pcicItemsForLevel: (level: string) => level === 'A1' ? mockItems : [mockUpper],
  findPcicItem: (id: string) => [...mockItems, mockUpper].find((item) => item.id === id),
  levelOfItem: (id: string) => id.startsWith('a1-') ? 'A1' : id === 'b1-upper' ? 'B1' : undefined,
  setPcicTarget: () => {},
}));

import { act, renderHook, waitFor } from '@testing-library/react-native';
import { getDb } from '@/lib/database';
import { RESUME_GAME_ID } from '@/lib/resumeRoute';
import { sm2NewCard, sm2Review } from '@/lib/sm2';
import { localDateString } from '@/lib/usageStats';
import { loadResumeValue, saveResumeValue } from '@/lib/resumeStore';
import { emptyFatigue, FATIGUE_KEY } from '../fatigue';
import { usePcicSession } from '../usePcicSession';
import { REVIEWS_BEFORE_NEW } from '@/lib/pcicSession';
import { saveNewAmongReviews } from '@/lib/learn/newAmongReviews';

const day = localDateString();
const reviewDay = '2026-01-01';
const review = (id: string, due = reviewDay) => ({ ...sm2Review(sm2NewCard(id), 'good', '2025-12-31'), due });
const open = async () => {
  const hook = renderHook(() => usePcicSession());
  await waitFor(() => expect(hook.result.current.loading).toBe(false));
  return hook;
};

beforeEach(async () => {
  const db = getDb();
  await db.setOnboarding('en', 'es');
  await db.resetPcicCards();
  await db.resetGameProgress(RESUME_GAME_ID);
  await db.setPcicLevel('A1');
  await db.setDailyNewLimit(5);
  await db.setPcicNewBonus(0, day);
  await db.setNoPileUp(true);
  await saveNewAmongReviews(db, false);
  await db.setSrsDay({ srsDay: reviewDay, srsDayStepOn: reviewDay });
  await db.setMissCap(false);
  await db.setTiredButton(false);
  await db.setFatigueDetector(false);
  await db.setNewWordGate(true);
});

const usedUpToday = async () => {
  const db = getDb();
  for (const item of mockItems.slice(0, 5)) await db.upsertPcicCard(sm2Review(sm2NewCard(item.id), 'good', day));
  await db.upsertPcicCard(review('a1-w5'));
};

it('asks for more new words when today\'s are used up and a review is due (noPileUp and new among reviews on)', async () => {
  await saveNewAmongReviews(getDb(), true);
  await usedUpToday();
  const hook = await open();
  expect(hook.result.current.askMoreNew).toBe(true);
});

it('asks when the budget runs out while grading and reviews are left', async () => {
  const db = getDb();
  await saveNewAmongReviews(db, true);
  await db.setDailyNewLimit(1); // 15 mock words: too few reviews to outlast a budget of 5 at one new word per 5 reviews
  for (let i = 0; i < 10; i++) await db.upsertPcicCard(review(`a1-w${i}`));
  const hook = await open();
  expect(hook.result.current.askMoreNew).toBe(false);
  for (let i = 0; i < 20 && !hook.result.current.askMoreNew && hook.result.current.current; i++) {
    await act(async () => { await hook.result.current.handleGrade('good'); });
  }
  expect(hook.result.current.askMoreNew).toBe(true);
});

it('"+5" adds five new words, the first within REVIEWS_BEFORE_NEW cards', async () => {
  await saveNewAmongReviews(getDb(), true);
  await usedUpToday();
  const hook = await open();
  await act(async () => { hook.result.current.handleAskMoreNew(5); });
  expect(hook.result.current.askMoreNew).toBe(false);
  expect(hook.result.current.newRemaining).toBe(5);
  expect(hook.result.current.queue.findIndex((c) => c.state === 'new')).toBeLessThanOrEqual(REVIEWS_BEFORE_NEW);
});

it('does not ask again the same day after "No, only reviews"', async () => {
  await saveNewAmongReviews(getDb(), true);
  await usedUpToday();
  const first = await open();
  expect(first.result.current.askMoreNew).toBe(true);
  await act(async () => { first.result.current.handleDeclineMoreNew(); });
  expect(first.result.current.askMoreNew).toBe(false);
  first.unmount();
  const second = await open();
  expect(second.result.current.askMoreNew).toBe(false);
});

it('keeps the old behavior with new among reviews off: no question', async () => {
  await saveNewAmongReviews(getDb(), false);
  await usedUpToday();
  const hook = await open();
  expect(hook.result.current.askMoreNew).toBe(false);
});

it('does not ask with a daily limit of 0: there are no "today\'s new words" to be used up', async () => {
  const db = getDb();
  await saveNewAmongReviews(db, true);
  await db.setDailyNewLimit(0);
  await db.upsertPcicCard(review('a1-w0'));
  await db.upsertPcicCard(review('a1-w1'));
  const hook = await open();
  expect(hook.result.current.askMoreNew).toBe(false);
  await act(async () => { await hook.result.current.handleGrade('good'); });
  expect(hook.result.current.askMoreNew).toBe(false);
});
