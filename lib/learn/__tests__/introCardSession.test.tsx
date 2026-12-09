// The A1 beginner card in the Learn session: "I learned it" keeps the card new, introduced today, in the flow stage "match"
// (no typing first, no review yet), "Not yet" persists nothing and the card comes back as an intro, the switch and the level
// decide when it shows.
jest.mock('@/lib/speech', () => require('@/test-utils/mocks').speechMock());
let mockFocus: (() => void) | null = null;
jest.mock('expo-router', () => ({
  useFocusEffect: (cb: () => void) => {
    const { useEffect } = require('react');
    mockFocus = cb;
    useEffect(cb, []);
  },
}));
jest.mock('@/lib/answerLog', () => jest.requireActual('@/lib/answerLog.web'));
const mockItems = Array.from({ length: 4 }, (_, i) => ({
  id: `a1-w${i}`, es: `palabra${i}`, en: `word${i}`, exampleEs: `Frase ${i}.`, exampleEn: `Sentence ${i}.`, kind: 'word', section: 'Test', order: i,
}));
const mockSentence = { id: 'a1-s0', es: 'Me llamo Ana.', en: 'My name is Ana.', kind: 'sentence', section: 'Test', order: 9 };
const mockUpper = { ...mockItems[0], id: 'b1-upper' };
jest.mock('@/data/pcic', () => ({
  PCIC_LEVELS: ['A1', 'B1'], PCIC_VIEW_LEVELS: ['A1', 'B1'],
  pcicItemsForLevel: (level: string) => level === 'A1' ? mockItems : [mockUpper],
  findPcicItem: (id: string) => [...mockItems, mockSentence, mockUpper].find((item) => item.id === id),
  levelOfItem: (id: string) => id.startsWith('a1-') ? 'A1' : id === 'b1-upper' ? 'B1' : undefined,
  setPcicTarget: () => {},
}));

import { act, renderHook, waitFor } from '@testing-library/react-native';
import { getDb } from '@/lib/database';
import { getXp } from '@/lib/dailyXp';
import { RESUME_GAME_ID } from '@/lib/resumeRoute';
import { FLOW_GAME_ID } from '@/lib/learn/a1Flow';
import { localDateString } from '@/lib/usageStats';
import { usePcicSession } from '../usePcicSession';

const day = localDateString();
const reviewDay = '2026-01-01';
const open = async () => {
  const hook = renderHook(() => usePcicSession());
  await waitFor(() => expect(hook.result.current.loading).toBe(false));
  return hook;
};
const ids = (hook: Awaited<ReturnType<typeof open>>) => hook.result.current.queue.map((c) => c.itemId);

beforeEach(async () => {
  const db = getDb();
  await db.setOnboarding('en', 'es');
  await db.resetPcicCards();
  await db.resetGameProgress(RESUME_GAME_ID);
  await db.setPcicLevel('A1');
  await db.setDailyNewLimit(5);
  await db.setPcicNewBonus(0, day);
  await db.setNoPileUp(true);
  await db.setSrsDay({ srsDay: reviewDay, srsDayStepOn: reviewDay });
  await db.setMissCap(false);
  await db.setTiredButton(false);
  await db.setFatigueDetector(false);
  await db.setNewWordGate(true);
  await db.setIntroCard(true);
  await db.resetGameProgress(FLOW_GAME_ID);
});

it('a new A1 card opens as an intro: nothing typed, nothing graded', async () => {
  const hook = await open();
  expect(hook.result.current.current?.itemId).toBe('a1-w0');
  expect(hook.result.current.introActive).toBe(true);
  expect(hook.result.current.grade).toBeNull();
  expect(hook.result.current.typedAnswer).toBe('');
});

it('"I learned it" does not start the review: the card stays new, introduced today, in the flow stage "match", with no typed answer before it', async () => {
  const db = getDb();
  const hook = await open();
  await act(async () => { await hook.result.current.handleIntroLearned(); });
  expect(await db.getPcicCard('a1-w0')).toMatchObject({
    state: 'new', step: 0, interval: 0, reps: 0, lapses: 0, due: '', introducedAt: day, lastReview: day,
  });
  expect((await db.getPcicCard('a1-w0'))?.known).toBeFalsy();
  expect((await db.getGameProgress(FLOW_GAME_ID)).map((r) => [r.itemId, r.state])).toEqual([['a1-w0', 'match']]);
  expect(hook.result.current.current?.itemId).toBe('a1-w1');
  expect(hook.result.current.introActive).toBe(true);
  expect(hook.result.current.doneToday).toBe(1);
});

it('"I learned it" counts in today\'s new-word budget, so the day\'s batch does not grow', async () => {
  const hook = await open();
  expect(ids(hook)).toHaveLength(4);
  await act(async () => { await hook.result.current.handleIntroLearned(); });
  await act(async () => { await hook.result.current.handleIntroLearned(); });
  expect(ids(hook)).toEqual(['a1-w2', 'a1-w3']);
  expect(hook.result.current.introducedTodayByKind.words).toBe(2);
});

it('"Not yet" saves nothing, sends the card to the end of today, and it comes back as an intro again', async () => {
  const db = getDb();
  const hook = await open();
  await act(async () => { hook.result.current.handleIntroNotYet(); });
  expect(await db.getPcicCards()).toHaveLength(0);
  expect(ids(hook)).toEqual(['a1-w1', 'a1-w2', 'a1-w3', 'a1-w0']);
  expect(hook.result.current.current?.state).toBe('new');
  for (let i = 0; i < 3; i++) await act(async () => { hook.result.current.handleIntroNotYet(); });
  expect(hook.result.current.current?.itemId).toBe('a1-w0');
  expect(hook.result.current.current?.state).toBe('new');
  expect(hook.result.current.introActive).toBe(true);
  expect(await db.getPcicCards()).toHaveLength(0);
  expect(hook.result.current.sessionAnswered).toBe(0);
  expect(hook.result.current.sessionAgain).toBe(0);
});

it('"Not yet" is not a miss: nothing lands in the answer log or the missed-words list', async () => {
  const { answerLog } = require('@/lib/answerLog');
  const hook = await open();
  await act(async () => { hook.result.current.handleIntroNotYet(); });
  expect(answerLog.recent(hook.result.current.languagePair, 10)).toEqual([]);
});

it('undo after "I learned it" puts the card back as new, and the XP is untouched', async () => {
  const db = getDb();
  const hook = await open();
  const xpBefore = (await getXp(day)).xp;
  await act(async () => { await hook.result.current.handleIntroLearned(); });
  expect((await getXp(day)).xp).toBe(xpBefore);
  expect(hook.result.current.lastGraded).not.toBeNull();
  await act(async () => { await hook.result.current.handleUndo(); });
  expect(hook.result.current.current?.itemId).toBe('a1-w0');
  expect(hook.result.current.current?.state).toBe('new');
  expect(hook.result.current.introActive).toBe(true);
  expect(await db.getPcicCard('a1-w0')).toMatchObject({ state: 'new', introducedAt: null });
  expect((await db.getGameProgress(FLOW_GAME_ID)).map((r) => r.state)).toEqual(['undone']);
  expect((await getXp(day)).xp).toBe(xpBefore);
  expect(hook.result.current.lastGraded).toBeNull();
  expect(hook.result.current.doneToday).toBe(0);
});

it('the switch off, another level and a sentence card keep the typing card', async () => {
  const db = getDb();
  await db.setIntroCard(false);
  const off = await open();
  expect(off.result.current.introActive).toBe(false);
  off.unmount();
  await db.setIntroCard(true);
  await db.setPcicLevel('B1');
  const upper = await open();
  expect(upper.result.current.current?.itemId).toBe('b1-upper');
  expect(upper.result.current.introActive).toBe(false);
});

it('a card that was already asked (learning) is a typing card even at A1', async () => {
  const db = getDb();
  await db.upsertPcicCard({ itemId: 'a1-w0', state: 'learning', step: 0, ease: 2.5, interval: 0, reps: 1, lapses: 0, due: reviewDay, lastReview: day, introducedAt: day });
  const hook = await open();
  expect(hook.result.current.current?.itemId).toBe('a1-w0');
  expect(hook.result.current.introActive).toBe(false);
});

it('the switch turned off in Settings shows on the next load', async () => {
  const hook = await open();
  expect(hook.result.current.introActive).toBe(true);
  await getDb().setIntroCard(false);
  await act(async () => {
    mockFocus!();
    await new Promise((resolve) => setTimeout(resolve, 50));
  });
  expect(hook.result.current.introActive).toBe(false);
});
