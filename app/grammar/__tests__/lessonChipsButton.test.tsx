// The conditional lesson (`verbChips` tables): the table-practice button is the filled one DIRECTLY under the chips card, before
// the first usage card, once, with 75 cells; a lesson without the flag keeps its outlined button at the bottom.
jest.mock('expo-speech', () => ({
  speak: jest.fn(),
  stop: jest.fn(),
  getAvailableVoicesAsync: jest.fn(async () => []),
}));
jest.mock('@/lib/speech', () => require('@/test-utils/mocks').speechMock());

let mockTopicId = 'condicional-simple';
let mockTheme: string | null = null;
const mockPush = jest.fn();
jest.mock('expo-router', () => ({
  useRouter: () => ({ back: jest.fn(), push: mockPush, replace: jest.fn() }),
  usePathname: () => '/grammar',
  useFocusEffect: (cb: () => void) => {
    const { useEffect } = require('react');
    useEffect(cb, []);
  },
  useLocalSearchParams: () => ({ topic: mockTopicId }),
}));
jest.mock('@/lib/ThemeContext', () => {
  const actual = jest.requireActual('@/lib/ThemeContext');
  return { ...actual, useTheme: () => ({ ...actual.useTheme(), ...(mockTheme ? { theme: mockTheme } : {}) }) };
});

import { StyleSheet } from 'react-native';
import { fireEvent, render, screen } from '@testing-library/react-native';

import { getDb } from '@/lib/database.web';
import Colors from '@/constants/Colors';
import GrammarLessonScreen from '../[topic]';
import { makeFlush } from '@/test-utils/flush';

const flush = makeFlush(4);

// the testIDs in document order
const order = (): string[] => {
  const out: string[] = [];
  const walk = (n: unknown) => {
    if (!n || typeof n !== 'object') return;
    if (Array.isArray(n)) return n.forEach(walk);
    const node = n as { props?: { testID?: string }; children?: unknown };
    if (node.props?.testID) out.push(node.props.testID);
    walk(node.children);
  };
  walk(screen.toJSON());
  return out;
};

describe('lesson screen: the table button of a verbChips lesson', () => {
  beforeEach(async () => {
    jest.clearAllMocks();
    mockTheme = null;
    const db = getDb();
    await db.setOnboarding('en', 'es');
    (db as any).__setLevelForTest('A1');
  });

  it('is exactly one, before the first usage card, says 75, and opens the deck', async () => {
    mockTopicId = 'condicional-simple';
    const view = render(<GrammarLessonScreen />);
    await flush();

    expect(screen.getAllByTestId('grammar-start-tabledeck')).toHaveLength(1);
    expect(screen.getByText('Practice the table · 75 cells')).toBeTruthy();
    const ids = order();
    const at = ids.indexOf('grammar-start-tabledeck');
    expect(at).toBeGreaterThan(ids.indexOf('verbchip-haber'));
    expect(at).toBeLessThan(ids.indexOf('tap-usage-view'));
    expect(at).toBeLessThan(ids.indexOf('grammar-start-choice'));
    // directly under the card: nothing but the card's own parts between the last chip row and the button
    expect(ids.slice(ids.indexOf('verbchips-row-5') + 1, at).filter((i) => !/^(chip-form|verbchips-en)/.test(i))).toEqual([]);

    fireEvent.press(screen.getByTestId('grammar-start-tabledeck'));
    expect(mockPush).toHaveBeenCalledWith('/grammar/deck/condicional-simple');
    view.unmount();
  });

  it.each([
    ['classic', 'light', Colors.light.tint],
    ['night', 'night-dark', '#F472B6'],
  ])('is filled (%s)', async (_n, theme, fill) => {
    mockTopicId = 'condicional-simple';
    mockTheme = theme;
    const view = render(<GrammarLessonScreen />);
    await flush();
    const flat = StyleSheet.flatten(screen.getByTestId('grammar-start-tabledeck').props.style);
    expect(flat.backgroundColor).toBe(fill);
    view.unmount();
  });

  it('a lesson without verbChips (ser-estar) keeps its one button at the bottom, after the practice buttons', async () => {
    mockTopicId = 'ser-estar';
    const view = render(<GrammarLessonScreen />);
    await flush();
    expect(screen.getAllByTestId('grammar-start-tabledeck')).toHaveLength(1);
    expect(screen.getByText('Practice the table · 10 cells')).toBeTruthy();
    const ids = order();
    expect(ids.indexOf('grammar-start-tabledeck')).toBeGreaterThan(ids.findIndex((i) => i.startsWith('grammar-start-') && i !== 'grammar-start-tabledeck'));
    expect(ids).not.toContain('verbchips-rows');
    view.unmount();
  });
});
