jest.mock('@/lib/speech', () => require('@/test-utils/mocks').speechMock());
jest.mock('expo-router', () => require('@/test-utils/mocks').focusEffectRouterMock());
jest.mock('@/lib/answerLog', () => jest.requireActual('@/lib/answerLog.web'));
const mockItems = Array.from({ length: 12 }, (_, i) => ({
  id: `a1-w${i}`, es: `palabra${i}`, en: `word${i}`, kind: 'word', section: 'Test', order: i,
}));
jest.mock('@/data/pcic', () => ({
  PCIC_LEVELS: ['A1'], PCIC_VIEW_LEVELS: ['A1'], pcicItemsForLevel: () => mockItems,
  findPcicItem: (id: string) => mockItems.find(i => i.id === id), levelOfItem: () => 'A1', setPcicTarget: () => {},
}));

import { createRef, forwardRef, useImperativeHandle } from 'react';
import { act, render } from '@testing-library/react-native';
import { getDb } from '@/lib/database';
import { usePcicSession } from '@/lib/learn/usePcicSession';
import { RESUME_GAME_ID } from '@/lib/resumeRoute';
import { sm2NewCard } from '@/lib/sm2';
import { localDateString } from '@/lib/usageStats';
import { makeFlush } from '@/test-utils/flush';
import PcicCardView from '@/components/learn/PcicCardView';

const flush = makeFlush(8);
const original = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
let clock: number;
let day: string;
const sessionRef = createRef<ReturnType<typeof usePcicSession>>();
const Screen = forwardRef<ReturnType<typeof usePcicSession>>(function Screen(_props, ref) {
  const session = usePcicSession();
  useImperativeHandle(ref, () => session, [session]);
  return <PcicCardView {...session} />;
});
beforeEach(async () => {
  const saved = new Map<string, string>();
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: {
    getItem: (key: string) => saved.get(key) ?? null, setItem: (key: string, value: string) => saved.set(key, value),
  } });
  clock = Date.now(); day = localDateString();
  jest.spyOn(Date, 'now').mockImplementation(() => clock);
  const db = getDb();
  await db.setOnboarding('en', 'es'); await db.resetPcicCards(); await db.resetGameProgress(RESUME_GAME_ID);
  await db.setPcicLevel('A1'); await db.setPcicNewBonus(0, day);
  await db.setTiredButton(false); await db.setMissCap(false); await db.setFatigueDetector(false);
  // the first two go wrong often
  for (let i = 0; i < mockItems.length; i++) await db.upsertPcicCard({ ...sm2NewCard(`a1-w${i}`),
    state: 'review', introducedAt: '2000-01-01', due: day, interval: 1, reps: 16, lapses: i < 2 ? 8 : 0 });
});
afterEach(() => {
  jest.restoreAllMocks();
  if (original) Object.defineProperty(globalThis, 'localStorage', original);
  else Reflect.deleteProperty(globalThis, 'localStorage');
});


const open = async () => { const screen = render(<Screen ref={sessionRef} />); await flush(); return screen; };
const top = () => sessionRef.current!.queue[0].itemId;
const grade = async (g: 'good' | 'again') => { clock += 1000; await act(async () => { await sessionRef.current!.handleGrade(g); }); await flush(); };

it('asks four easy words, then a hard one', async () => {
  await open();
  const asked: string[] = [];
  for (let i = 0; i < 10; i++) { asked.push(top()); await grade('good'); }
  expect(asked.map((id) => (['a1-w0', 'a1-w1'].includes(id) ? 'H' : 'e')).join('')).toBe('eeeeHeeeeH');
});

it('a mistake puts easy words first again, and undo takes that back', async () => {
  await open();
  for (let i = 0; i < 3; i++) await grade('good');
  const fourth = top();
  await grade('again');
  expect(sessionRef.current!.queue.slice(0, 4).every((c) => c.lapses === 0)).toBe(true);
  await act(async () => { await sessionRef.current!.handleUndo(); }); await flush();
  expect(top()).toBe(fourth);
  await grade('good');
  expect(['a1-w0', 'a1-w1']).toContain(top());
});
