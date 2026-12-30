// User feedback ("the progress bar doesn't work here for some reason", A2): the batch base (batchBase) of the "+N new words" batch was
// a measurement valid for ONE LEVEL, but it also stayed in place after a level switch. After +15 on A1 (base = the cards
// the day had finished so far on A1), the progress bar on the other level stayed at 0% until more cards than the base
// had been finished there. Mock pattern: pcicMoreNewSteps.test.tsx.

jest.mock('@/lib/speech', () => require('@/test-utils/mocks').speechMock());

const mockPush = jest.fn();
const mockFocus = new Set<() => void>();
// Settings lies over the tab: `refocus` is the way back from it.
jest.mock('expo-router', () => ({
  router: { push: (to: unknown) => mockPush(to) },
  useRouter: () => ({ push: (to: unknown) => mockPush(to) }),
  useFocusEffect: (cb: () => void) => {
    const { useEffect } = require('react');
    useEffect(() => {
      mockFocus.add(cb);
      cb();
      return () => { mockFocus.delete(cb); };
    }, [cb]);
  },
}));

jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, left: 0, right: 0, bottom: 0 }),
}));

const mkItems = (prefix: string, n: number) =>
  Array.from({ length: n }, (_, i) => ({
    id: `${prefix}-w${i}`,
    es: `${prefix}palabra${i}`,
    en: `${prefix}word${i}`,
    kind: 'word' as const,
    section: 'Test',
    order: i,
  }));
const mockA1Items = mkItems('a1', 50);
const mockB1Items = mkItems('b1', 100);
const mockItemsByLevel: Record<string, ReturnType<typeof mkItems>> = { A1: mockA1Items, B1: mockB1Items };
jest.mock('@/data/pcic', () => ({
  PCIC_LEVELS: ['A1', 'B1'],
  PCIC_VIEW_LEVELS: ['A1', 'B1'],
  pcicItemsForLevel: (level: string) => mockItemsByLevel[level] ?? [],
  findPcicItem: (id: string) => [...mockA1Items, ...mockB1Items].find((i) => i.id === id),
  levelOfItem: (id: string) => (id.startsWith('a1-') ? 'A1' : id.startsWith('b1-') ? 'B1' : undefined),
  setPcicTarget: () => {},
}));

import { StyleSheet } from 'react-native';
import { act, fireEvent, render } from '@testing-library/react-native';

import { getDb } from '@/lib/database';
import { sm2NewCard, sm2Review } from '@/lib/sm2';
import { localDateString } from '@/lib/usageStats';
import PcicScreen from '../index';
import { makeFlush } from '@/test-utils/flush';

jest.setTimeout(30000);

const flush = makeFlush(8);

describe('PCIC tab: the progress bar also advances on the other level', () => {
  const today = localDateString();

  // The daily budget (10) is used up on A1: 10 words done today, the queue is empty, the "done for today" screen shows up.
  beforeEach(async () => {
    await getDb().resetPcicCards();
    await getDb().setPcicNewBonus(0, today);
    for (const item of mockA1Items.slice(0, 10)) await getDb().upsertPcicCard(sm2Review(sm2NewCard(item.id), 'good', today));
    // a word of an earlier day: the first day has a done screen of its own (components/learn/LearnDone.tsx)
    await getDb().upsertPcicCard({ ...sm2NewCard('b1-w49'), state: 'review', introducedAt: '2026-01-01', lastReview: '2026-01-01', due: '2999-01-01' });
    await getDb().setPcicLevel('A1');
  });

  it('after +15 on A1, switching to B1: the first finished card already moves the bar', async () => {
    const { getByTestId, getByText } = render(<PcicScreen />);
    await flush();
    fireEvent.press(getByTestId('learn-more-new-15'));
    await flush();

    // changed in Settings, then back on the tab
    await getDb().setPcicLevel('B1');
    await act(async () => { mockFocus.forEach((cb) => cb()); });
    await flush();
    expect(getByText('B1 ▾')).toBeTruthy();
    expect(StyleSheet.flatten(getByTestId('learn-progress-fill').props.style).width).toBe('0%');

    for (let i = 0; i < 5; i++) {
      fireEvent.press(getByText("Don't learn this"));
      await flush();
    }
    const width = StyleSheet.flatten(getByTestId('learn-progress-fill').props.style).width as string;
    // 5 skipped, each brought in the next new word, 15 to go: 5 / (20 - 1).
    expect(parseFloat(width)).toBeCloseTo((5 / 19) * 100, 1);
  });

  it('the +N batch base stays on its own level: after +15 on A1, staying on A1 the bar starts from 0%', async () => {
    const { getByTestId } = render(<PcicScreen />);
    await flush();
    fireEvent.press(getByTestId('learn-more-new-15'));
    await flush();
    expect(StyleSheet.flatten(getByTestId('learn-progress-fill').props.style).width).toBe('0%');
  });
});
