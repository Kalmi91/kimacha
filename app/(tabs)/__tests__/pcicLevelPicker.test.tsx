// The first chip of the PCIC header is the level; it leads to Settings, the only place to change it. Back from there the tab serves the
// deck of the new level, and progress is kept separate per level. The sheet is only the first choice of a direction without a level.
// Mock pattern: pcicSpeak.test.tsx (db, router, speech, data/pcic).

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

// Two levels, one item each, so that switching and separation can be checked
// independently of the real PCIC corpus.
const A1_ITEM = { id: 'a1-w1', es: 'hola', en: 'hello', kind: 'word' as const, section: 'Test', order: 0 };
const B1_ITEM = { id: 'b1-w1', es: 'vida', en: 'life', kind: 'word' as const, section: 'Test', order: 0 };
const ITEMS_BY_LEVEL: Record<string, typeof A1_ITEM[]> = { A1: [A1_ITEM], B1: [B1_ITEM] };
// matchesLevel in lib/pcicLevels.ts calls levelOfItem of the mocked data/pcic
// (in the real corpus this decides the ACTUAL level of an item, not the id
// prefix); here it is derived from the fixed ITEMS_BY_LEVEL fixture
// so that the mock follows the shape of the real module.
jest.mock('@/data/pcic', () => ({
  PCIC_LEVELS: ['A1', 'B1'],
  PCIC_VIEW_LEVELS: ['A1', 'B1'],
  pcicItemsForLevel: (level: string) => ITEMS_BY_LEVEL[level] ?? [],
  findPcicItem: (id: string) => [A1_ITEM, B1_ITEM].find((i) => i.id === id),
  levelOfItem: (id: string) => (id === A1_ITEM.id ? 'A1' : id === B1_ITEM.id ? 'B1' : undefined),
  setPcicTarget: () => {},
}));

import { act, fireEvent, render } from '@testing-library/react-native';
import { TextInput } from 'react-native';

import { getDb } from '@/lib/database';
import PcicScreen from '../index';
import { makeFlush } from '@/test-utils/flush';

const flush = makeFlush(4);

// what the level button of Settings does (components/settings/LevelChoice.tsx), then the way back
const changeInSettings = async (level: 'A1' | 'B1') => {
  await getDb().setPcicLevel(level);
  await act(async () => { mockFocus.forEach((cb) => cb()); });
  await flush();
};

describe('PCIC tab: level', () => {
  beforeEach(async () => {
    mockPush.mockClear();
    await getDb().resetPcicCards();
    await getDb().setIntroCard(false); // the A1 intro card has its own tests (pcicIntroCard, introCardSession)
    await getDb().setPcicLevel('B1');
  });

  it('the header shows the level and leads to Settings, no sheet opens', async () => {
    const { getByText, queryByText } = render(<PcicScreen />);
    await flush();
    // The progress reset is not in the Learn header (it lives in Settings: settingsReset.test.tsx).
    expect(queryByText('🗑️')).toBeNull();
    expect(getByText('life')).toBeTruthy();

    fireEvent.press(getByText('B1 ▾'));
    await flush();
    expect(mockPush).toHaveBeenCalledWith('/settings-learning');
    expect(queryByText('Beginner')).toBeNull();
  });

  it('a level changed in Settings gives its deck on the way back', async () => {
    const { getByText, queryByText } = render(<PcicScreen />);
    await flush();
    await changeInSettings('A1');
    expect(getByText('A1 ▾')).toBeTruthy();
    expect(getByText('hello')).toBeTruthy();
    expect(queryByText('life')).toBeNull();
  });

  it('progress is separate per level: the B1 "Knew it" survives a visit to A1', async () => {
    const { getByText, UNSAFE_getByType } = render(<PcicScreen />);
    await flush();
    fireEvent.changeText(UNSAFE_getByType(TextInput), 'vida');
    fireEvent.press(getByText('✓ Check'));
    await flush();
    fireEvent.press(getByText('Next → Knew it'));
    await flush();

    await changeInSettings('A1');
    expect(getByText('hello')).toBeTruthy();
    await changeInSettings('B1');

    const cards = await getDb().getPcicCards();
    expect(cards.find((c) => c.itemId === 'b1-w1')?.state).not.toBe('new');
  });

  it('a direction without a level asks for one, and the pick is saved', async () => {
    jest.spyOn(getDb(), 'hasPcicLevel').mockResolvedValueOnce(false);
    const { getByText } = render(<PcicScreen />);
    await flush();
    fireEvent.press(getByText('Beginner'));
    await flush();
    expect(getByText('hello')).toBeTruthy();
    expect(await getDb().getPcicLevel()).toBe('A1');
  });
});
