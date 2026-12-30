// Article button row on the PCIC typing card. Mock pattern:
// pcicSpeak.test.tsx (db, router, speech, data/pcic).

jest.mock('@/lib/speech', () => require('@/test-utils/mocks').speechMock());

jest.mock('expo-router', () => require('@/test-utils/mocks').focusEffectRouterMock());

// useDockLift (the PCIC docked bar) now calls useSafeAreaInsets, which
// throws without a SafeAreaProvider; its size does not matter here, it just must not throw.
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, left: 0, right: 0, bottom: 0 }),
}));

// One fixed item with an article, so the input of composeAnswer can be checked
// independently of the real PCIC corpus.
// The id has a "b1-" prefix because lib/pcicLevels.ts decides the
// level filter from the id prefix (the tab starts at the B1 base level).
const FIXTURE_ITEM = { id: 'b1-x1', es: 'el perro', en: 'dog', kind: 'word' as const, section: 'Test', order: 0 };
jest.mock('@/data/pcic', () => ({
  PCIC_LEVELS: ['B1'],
  PCIC_VIEW_LEVELS: ['B1'],
  pcicItemsForLevel: () => [FIXTURE_ITEM],
  findPcicItem: (id: string) => (id === 'b1-x1' ? FIXTURE_ITEM : undefined),
  setPcicTarget: () => {},
}));

import { fireEvent, render } from '@testing-library/react-native';
import { TextInput } from 'react-native';

import { getDb } from '@/lib/database';
import PcicScreen from '../index';
import { makeFlush } from '@/test-utils/flush';

const flush = makeFlush(4);

describe('PCIC tab: article button row', () => {
  beforeEach(async () => {
    await getDb().resetPcicCards();
  });

  it('the ⊘ (default) chip appears on a word item', async () => {
    const { getByText } = render(<PcicScreen />);
    await flush();

    expect(getByText('⊘')).toBeTruthy();
  });

  it('a press writes the article in front of the typed word, and into an empty field', async () => {
    const { getByText, UNSAFE_getByType } = render(<PcicScreen />);
    await flush();
    const field = () => UNSAFE_getByType(TextInput);

    fireEvent.press(getByText('la'));
    expect(field().props.value).toBe('la ');
    fireEvent.press(getByText('⊘'));
    expect(field().props.value).toBe('');
    fireEvent.changeText(field(), 'perro');
    fireEvent.press(getByText('el'));
    expect(field().props.value).toBe('el perro');
    fireEvent.press(getByText('✓ Check'));
    await flush();
    expect(field().props.value).toBe('el perro');
  });

  it('a press swaps the article typed by hand, and Check grades the new one', async () => {
    const { getByText, UNSAFE_getByType } = render(<PcicScreen />);
    await flush();
    const field = () => UNSAFE_getByType(TextInput);

    fireEvent.changeText(field(), 'la per');
    fireEvent.press(getByText('los'));
    expect(field().props.value).toBe('los per');
    fireEvent.press(getByText('el'));
    expect(field().props.value).toBe('el per');
    fireEvent.changeText(field(), 'el perro');
    fireEvent.press(getByText('✓ Check'));
    await flush();
    expect(field().props.value).toBe('el perro');
  });

  it('a press right after "la" waits for the next character: a space swaps, a letter makes it a word', async () => {
    const { getByText, UNSAFE_getByType } = render(<PcicScreen />);
    await flush();
    const field = () => UNSAFE_getByType(TextInput);

    fireEvent.changeText(field(), 'la');
    fireEvent.press(getByText('el'));
    expect(field().props.value).toBe('la');
    fireEvent.changeText(field(), 'la ');
    expect(field().props.value).toBe('el ');
    fireEvent.changeText(field(), 'la p'); // a letter that was on its way while the swap was drawn
    expect(field().props.value).toBe('el p');
    fireEvent.changeText(field(), 'el pe');
    fireEvent.changeText(field(), 'la pe'); // the learner changed it back
    expect(field().props.value).toBe('la pe');

    fireEvent.changeText(field(), 'la');
    fireEvent.press(getByText('el'));
    fireEvent.changeText(field(), 'lad');
    expect(field().props.value).toBe('el lad');
    fireEvent.changeText(field(), 'el lado');
    expect(field().props.value).toBe('el lado');
    // an article typed after the press is the learner's own later choice
    fireEvent.changeText(field(), '');
    fireEvent.changeText(field(), 'la');
    fireEvent.changeText(field(), 'la m');
    expect(field().props.value).toBe('la m');
  });
});
