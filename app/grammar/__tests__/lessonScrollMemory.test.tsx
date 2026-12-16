// The lesson screen remembers its scroll position (lib/grammar/scrollMemory.ts): coming back from the table deck restores it, and
// a tap on a chip (which changes the height of the content) never moves it.
jest.mock('expo-speech', () => ({
  speak: jest.fn(),
  stop: jest.fn(),
  getAvailableVoicesAsync: jest.fn(async () => []),
}));
jest.mock('@/lib/speech', () => require('@/test-utils/mocks').speechMock());

const mockPush = jest.fn();
jest.mock('expo-router', () => ({
  useRouter: () => ({ back: jest.fn(), push: mockPush, replace: jest.fn() }),
  usePathname: () => '/grammar',
  useFocusEffect: (cb: () => void) => {
    const { useEffect } = require('react');
    useEffect(cb, []);
  },
  useLocalSearchParams: () => ({ topic: 'condicional-simple' }),
}));

import { ScrollView } from 'react-native';
import { act, fireEvent, render, screen } from '@testing-library/react-native';

import { getDb } from '@/lib/database.web';
import { getScrollY, setScrollY } from '@/lib/grammar/scrollMemory';
import GrammarLessonScreen from '../[topic]';
import { makeFlush } from '@/test-utils/flush';

const flush = makeFlush(4);

const scrollView = () => screen.UNSAFE_getByType(ScrollView);
const scrollOf = (y: number) => ({ nativeEvent: { contentOffset: { y, x: 0 }, contentSize: { width: 360, height: 4000 }, layoutMeasurement: { width: 360, height: 800 } } });
// the content got taller or shorter (a chip showed another sentence)
const resize = (h: number) => act(() => { fireEvent(scrollView(), 'contentSizeChange', 360, h); });

describe('lesson screen scroll position', () => {
  let scrollTo: jest.SpyInstance;
  beforeEach(async () => {
    jest.clearAllMocks();
    setScrollY('condicional-simple', 0);
    const db = getDb();
    await db.setOnboarding('en', 'es');
    (db as any).__setLevelForTest('A1');
  });
  afterEach(() => scrollTo?.mockRestore());

  const mount = async () => {
    const view = render(<GrammarLessonScreen />);
    await flush();
    scrollTo = jest.spyOn(scrollView().instance as unknown as { scrollTo: (o: unknown) => void }, 'scrollTo').mockImplementation(() => {});
    return view;
  };

  it('coming back from the deck puts the lesson back where it was', async () => {
    let view = await mount();
    fireEvent.scroll(scrollView(), scrollOf(640));
    expect(getScrollY('condicional-simple')).toBe(640);
    fireEvent.press(screen.getByTestId('grammar-start-tabledeck'));
    expect(mockPush).toHaveBeenCalledWith('/grammar/deck/condicional-simple');
    view.unmount();
    // the deck's back arrow shows the lesson screen again
    view = await mount();
    resize(4000);
    expect(scrollTo).toHaveBeenLastCalledWith({ y: 640, animated: false });
    view.unmount();
  });

  it('a chip tap changes the content height but never moves the scroll position', async () => {
    const view = await mount();
    fireEvent.scroll(scrollView(), scrollOf(420));
    for (const [verb, h] of [['haber', 4040], ['ir', 3980], ['hablar', 4000]] as const) {
      fireEvent.press(screen.getByTestId(`verbchip-${verb}`));
      resize(h);
    }
    fireEvent.press(screen.getAllByTestId('tap-chip-3')[0]);
    resize(4010);
    expect(scrollTo).toHaveBeenCalled();
    for (const call of scrollTo.mock.calls) expect(call[0]).toEqual({ y: 420, animated: false });
    expect(getScrollY('condicional-simple')).toBe(420);
    view.unmount();
  });
});
