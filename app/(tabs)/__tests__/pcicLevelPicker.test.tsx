// The first chip of the PCIC header is the
// level; tapping it opens the level picker sheet; after choosing, the tab
// immediately serves the deck of the chosen level, and progress is kept separate per level.
// Mock pattern: pcicSpeak.test.tsx (db, router, speech, data/pcic).

jest.mock('@/lib/speech', () => require('@/test-utils/mocks').speechMock());

jest.mock('expo-router', () => require('@/test-utils/mocks').focusEffectRouterMock());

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

import { fireEvent, render } from '@testing-library/react-native';
import { TextInput } from 'react-native';

import { getDb } from '@/lib/database';
import PcicScreen from '../index';
import { makeFlush } from '@/test-utils/flush';

const flush = makeFlush(4);

describe('PCIC tab: level picker', () => {
  beforeEach(async () => {
    await getDb().resetPcicCards();
    await getDb().setIntroCard(false); // the A1 intro card has its own tests (pcicIntroCard, introCardSession)
    await getDb().setPcicLevel('B1');
  });

  it('the header shows the active level, the sheet also offers the other level', async () => {
    const { getByText, queryByText } = render(<PcicScreen />);
    await flush();

    expect(getByText('B1 ▾')).toBeTruthy();
    // The 🗑️ progress reset is not in the Learn header (it lives in Settings: settingsReset.test.tsx).
    expect(queryByText('🗑️')).toBeNull();
    // The English prompt of the B1 item is shown by default.
    expect(getByText('life')).toBeTruthy();

    fireEvent.press(getByText('B1 ▾'));
    await flush();

    expect(getByText('Beginner')).toBeTruthy();
    expect(getByText('Intermediate')).toBeTruthy();
  });

  it('choosing another level immediately gives its deck, and persists the choice', async () => {
    const { getByText, queryByText } = render(<PcicScreen />);
    await flush();

    fireEvent.press(getByText('B1 ▾'));
    await flush();
    fireEvent.press(getByText('Beginner'));
    await flush();

    expect(getByText('A1 ▾')).toBeTruthy();
    expect(getByText('hello')).toBeTruthy();
    expect(queryByText('life')).toBeNull();
    expect(await getDb().getPcicLevel()).toBe('A1');
  });

  it('progress is separate per level: the B1 "Knew it" does not vanish when switching to A1, and survives switching back from A1', async () => {
    const { getByText, UNSAFE_getByType } = render(<PcicScreen />);
    await flush();

    // Marks the B1 item as "Knew it" with the docked Next.
    fireEvent.changeText(UNSAFE_getByType(TextInput), 'vida');
    fireEvent.press(getByText('✓ Check'));
    await flush();
    fireEvent.press(getByText('Next → Knew it'));
    await flush();

    // Switches to A1.
    fireEvent.press(getByText('B1 ▾'));
    await flush();
    fireEvent.press(getByText('Beginner'));
    await flush();
    expect(getByText('hello')).toBeTruthy();

    // Back to B1: the word that entered "learning" earlier is no longer 'new'.
    fireEvent.press(getByText('A1 ▾'));
    await flush();
    fireEvent.press(getByText('Intermediate'));
    await flush();

    const cards = await getDb().getPcicCards();
    const b1Card = cards.find((c) => c.itemId === 'b1-w1');
    expect(b1Card?.state).not.toBe('new');
  });
});
