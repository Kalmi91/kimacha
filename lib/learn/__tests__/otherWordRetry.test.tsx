// Another card's right word with the same translation gets a notice and a free retry, on a word card of every language.
jest.mock('@/lib/speech', () => require('@/test-utils/mocks').speechMock());
jest.mock('expo-router', () => ({
  useFocusEffect: (cb: () => void) => {
    const { useEffect } = require('react');
    useEffect(cb, []);
  },
}));
jest.mock('@/lib/answerLog', () => jest.requireActual('@/lib/answerLog.web'));
jest.mock('@/data/pcic', () => {
  const mockWord = (id: string, order: number, en: string, word: string) => ({ id, order, en, es: word, de: word, hu: word, kind: 'word', section: 'Test', pos: en.startsWith('to ') ? 'verb' : 'noun' });
  const items = [
    mockWord('b-1', 0, 'to trust', 'bízik'),
    mockWord('b-2', 1, 'to trust', 'megbízik'),
    mockWord('b-3', 2, 'house', 'ház'),
  ];
  return {
    PCIC_LEVELS: ['B1'], PCIC_VIEW_LEVELS: ['B1'],
    pcicItemsOfTarget: () => [], pcicItemsForLevel: () => items,
    findPcicItem: (id: string) => items.find((item) => item.id === id),
    levelOfItem: () => 'B1',
    setPcicTarget: () => {},
  };
});

import { act, renderHook, waitFor } from '@testing-library/react-native';
import { answerLog } from '@/lib/answerLog';
import { getDb } from '@/lib/database';
import { speak, speakAuto } from '@/lib/speech';
import { pairOf } from '@/lib/languagePair';
import { RESUME_GAME_ID } from '@/lib/resumeRoute';
import { localDateString } from '@/lib/usageStats';
import { usePcicSession } from '../usePcicSession';
import { setLearnTipOpen } from '@/lib/learnTipOpen';
import { saveNewAmongReviews } from '@/lib/learn/newAmongReviews';

const day = localDateString();
type Hook = ReturnType<typeof renderHook<ReturnType<typeof usePcicSession>, unknown>>;
const open = async (target: 'hu' | 'de' | 'es') => {
  await getDb().setOnboarding('en', target);
  const hook = renderHook(() => usePcicSession());
  await waitFor(() => expect(hook.result.current.loading).toBe(false));
  expect(hook.result.current.current?.itemId).toBe('b-1');
  return hook;
};
const check = async (hook: Hook, typed: string) => {
  act(() => { hook.result.current.setTypedAnswer(typed); });
  await act(async () => { await hook.result.current.handleCheck(); });
};

beforeEach(async () => {
  const db = getDb();
  await db.resetPcicCards();
  await db.resetGameProgress(RESUME_GAME_ID);
  await db.setPcicLevel('B1');
  await db.setDailyNewLimit(5);
  await db.setPcicNewBonus(0, day);
  await db.setNoPileUp(true);
  await saveNewAmongReviews(db, false);
  await db.setMissCap(false);
  await db.setTiredButton(false);
  await db.setFatigueDetector(false);
});

it('gives a free retry for the other word, then grades as usual', async () => {
  const hook = await open('hu');
  const stored = await getDb().getPcicCard('b-1');
  jest.mocked(speak).mockClear();
  jest.mocked(speakAuto).mockClear();
  await check(hook, 'megbízik');
  expect(hook.result.current.grade).toBeNull();
  expect(hook.result.current.otherWord).toBe('megbízik');
  expect(hook.result.current.typedAnswer).toBe('');
  expect(hook.result.current.current?.itemId).toBe('b-1');
  expect(answerLog.recent(pairOf('hu', 'en'), 10)).toEqual([]);
  expect(await getDb().getPcicCard('b-1')).toEqual(stored);
  expect(speak).not.toHaveBeenCalled();
  expect(speakAuto).not.toHaveBeenCalled();
  // the same other word again: the same notice again
  await check(hook, 'megbízik');
  expect(hook.result.current.grade).toBeNull();
  expect(hook.result.current.otherWord).toBe('megbízik');
  await check(hook, 'bízik');
  expect(hook.result.current.grade?.match).toBe('exact');
  expect(hook.result.current.otherWord).toBeNull();
  // the result still knows the other word (typed twice, kept once), to say how the two differ; the next card does not
  expect(hook.result.current.otherWords).toEqual(['megbízik']);
  await act(async () => { await hook.result.current.handleGrade('good'); });
  expect(hook.result.current.otherWords).toBeUndefined();
});

it('takes the think time from the graded Check, not from the free one', async () => {
  let now = Date.now();
  const clock = jest.spyOn(Date, 'now').mockImplementation(() => now);
  const hook = await open('hu');
  now += 1000;
  await check(hook, 'megbízik');
  now += 4000;
  await check(hook, 'bízik');
  await act(async () => { await hook.result.current.handleGrade('good'); });
  expect(hook.result.current.lastGraded?.answerThinkMs).toBe(5000);
  clock.mockRestore();
});

it('grades a really wrong word as today, and the next card has no notice', async () => {
  const hook = await open('hu');
  await check(hook, 'megbízik');
  await check(hook, 'ház');
  expect(hook.result.current.grade?.match).toBe('wrong');
  expect(hook.result.current.otherWord).toBeNull();
  await act(async () => { await hook.result.current.handleGrade('again'); });
  expect(hook.result.current.current?.itemId).toBe('b-2');
  expect(hook.result.current.otherWord).toBeNull();
});

it('drops the notice when the card is replaced without a Check', async () => {
  const hook = await open('hu');
  await check(hook, 'megbízik');
  await act(async () => { await hook.result.current.handleDontLearn(); });
  expect(hook.result.current.current?.itemId).not.toBe('b-1');
  expect(hook.result.current.otherWord).toBeNull();
});

it('reveals the answer on an empty Check after the notice', async () => {
  const hook = await open('hu');
  await check(hook, 'megbízik');
  await check(hook, '');
  expect(hook.result.current.grade?.match).toBe('wrong');
  expect(hook.result.current.otherWord).toBeNull();
});

it.each(['de', 'es'] as const)('gives the same free retry with target %s', async (target) => {
  const hook = await open(target);
  await check(hook, 'megbízik');
  expect(hook.result.current.grade).toBeNull();
  expect(hook.result.current.otherWord).toBe('megbízik');
});

// Enter blurs the field right after the submit event, so the focus has to be asked for again a moment later.
it('asks for the focus again after the blur of Enter, on every notice', async () => {
  await getDb().setIntroCard(false); // the intro card has no field
  jest.useFakeTimers();
  const hook = await open('hu');
  const pass = (ms: number) => act(async () => { await jest.advanceTimersByTimeAsync(ms); });
  await pass(3000); // the focus tries of the fresh card are over
  act(() => { setLearnTipOpen(false); }); // a one-time tip over the card holds the keyboard back (row 408)
  const field = { focus: jest.fn(), blur: jest.fn(), isFocused: () => false };
  hook.result.current.inputRef.current = field as never;
  for (const round of [1, 2]) {
    await check(hook, 'megbízik');
    expect([round, hook.result.current.otherWord]).toEqual([round, 'megbízik']);
    field.focus.mockClear(); // the direct call of the Check itself
    await pass(150);
    expect([round, field.focus.mock.calls.length]).toEqual([round, 1]);
    await pass(3000);
  }
  jest.useRealTimers();
  await getDb().setIntroCard(true);
});

it('keeps another form of the word too, to say how the two forms differ', async () => {
  const hook = await open('hu');
  await check(hook, 'bízni');
  expect(hook.result.current.otherWordIsForm).toBe(true);
  await check(hook, 'bízik');
  expect(hook.result.current.otherWords).toEqual(['bízni']);
});
