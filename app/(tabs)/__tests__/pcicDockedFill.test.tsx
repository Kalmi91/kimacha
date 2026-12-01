// On the brutal skins the docked "Next → ..." button of the words card follows the grade colour
// of the matching button in the card: Knew it = 'b', Didn't know = 'a'. Mock pattern: pcicCardShell.test.tsx.

jest.mock('@/lib/speech', () => require('@/test-utils/mocks').speechMock());

jest.mock('expo-router', () => require('@/test-utils/mocks').focusEffectRouterMock());

jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, left: 0, right: 0, bottom: 0 }),
}));

jest.mock('@/lib/ThemeContext', () => ({
  useTheme: () => ({ theme: 'brand-light', skinMix: null }),
}));

const FIXTURE_ITEM = { id: 'b1-x1', es: 'vida', en: 'life', kind: 'word' as const, section: 'Test', order: 0 };
jest.mock('@/data/pcic', () => ({
  PCIC_LEVELS: ['B1'],
  PCIC_VIEW_LEVELS: ['B1'],
  pcicItemsForLevel: () => [FIXTURE_ITEM],
  levelOfItem: () => 'A1',
  findPcicItem: (id: string) => (id === 'b1-x1' ? FIXTURE_ITEM : undefined),
  setPcicTarget: () => {},
}));

import { StyleSheet, TextInput } from 'react-native';
import { fireEvent, render } from '@testing-library/react-native';

import { getDb } from '@/lib/database';
import { DockActionButton } from '@/components/learn/DockedAction';
import PcicScreen from '../index';
import { makeFlush } from '@/test-utils/flush';

const flush = makeFlush(4);
const bg = (el: { props: { style?: unknown } }) => (StyleSheet.flatten(el.props.style as never) as { backgroundColor?: string }).backgroundColor;

// The skin's own colour of a fill, read from a standalone button.
function fillBg(fill: 'a' | 'b'): string | undefined {
  const r = render(<DockActionButton testID="ref" tone="next" brutalFill={fill} onPress={() => {}} />);
  const c = bg(r.getByTestId('ref'));
  r.unmount();
  return c;
}

describe('PCIC tab: docked Next button fill on a brutal skin', () => {
  beforeEach(async () => {
    await getDb().resetPcicCards();
  });

  it('Next → Knew it is filled b, Next → Didn\'t know is filled a', async () => {
    const a = fillBg('a');
    const b = fillBg('b');
    expect(a).toBeTruthy();
    expect(b).not.toBe(a);

    const good = render(<PcicScreen />);
    await flush();
    fireEvent.changeText(good.UNSAFE_getByType(TextInput), 'vida');
    fireEvent.press(good.getByText('✓ Check'));
    await flush();
    expect(good.getByText('Next → Knew it')).toBeTruthy();
    expect(bg(good.getByTestId('learn-docked-action'))).toBe(b);
    good.unmount();

    await getDb().resetPcicCards();
    const again = render(<PcicScreen />);
    await flush();
    fireEvent.press(again.getByText('✓ Check'));
    await flush();
    expect(again.getByText("Next → Didn't know")).toBeTruthy();
    expect(bg(again.getByTestId('learn-docked-action'))).toBe(a);
  });
});
