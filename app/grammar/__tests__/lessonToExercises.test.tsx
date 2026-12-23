// The docked button of the lesson page that jumps to the exercises, and the one filled exercise button.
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
  useLocalSearchParams: () => ({ topic: 'adjetivo-concordancia' }),
}));

import { ScrollView } from 'react-native';
import { act, fireEvent, render, screen } from '@testing-library/react-native';

import { getDb } from '@/lib/database.web';
import { setScrollY } from '@/lib/grammar/scrollMemory';
import GrammarLessonScreen from '../[topic]';
import { ThemeProvider } from '@/lib/ThemeContext';
import { makeFlush } from '@/test-utils/flush';

const flush = makeFlush(4);
const TOPIC = 'adjetivo-concordancia';
const VIEW = 800;
const TOP = 4000;

const layout = (y: number, height: number) => ({ nativeEvent: { layout: { x: 0, y, width: 360, height } } });
const scrollView = () => screen.UNSAFE_getByType(ScrollView);
const scrollToY = (y: number) =>
  fireEvent.scroll(scrollView(), { nativeEvent: { contentOffset: { y, x: 0 }, contentSize: { width: 360, height: 5000 }, layoutMeasurement: { width: 360, height: VIEW } } });

describe.each(['brand', 'classic'] as const)('lesson page, way to the exercises (%s)', (palette) => {
  beforeEach(async () => {
    setScrollY(TOPIC, 0);
    const db = getDb();
    await db.setOnboarding('en', 'es');
    await db.setGrammarPalette(palette);
  });

  it('the button jumps to the exercises and goes away once they are in view', async () => {
    const view = render(
      <ThemeProvider>
        <GrammarLessonScreen />
      </ThemeProvider>
    );
    await flush();
    expect(screen.queryByTestId('lesson-to-exercises')).toBeNull();
    act(() => {
      fireEvent(scrollView(), 'layout', layout(0, VIEW));
      fireEvent(screen.getByTestId('lesson-exercises'), 'layout', layout(TOP, 600));
    });
    const scrollTo = jest.spyOn(scrollView().instance as unknown as { scrollTo: (o: unknown) => void }, 'scrollTo').mockImplementation(() => {});
    fireEvent.press(screen.getByTestId('lesson-to-exercises'));
    expect(scrollTo).toHaveBeenLastCalledWith({ y: TOP - 40, animated: true });
    scrollToY(TOP - 40);
    expect(screen.queryByTestId('lesson-to-exercises')).toBeNull();
    scrollToY(100);
    expect(screen.getByTestId('lesson-to-exercises')).toBeTruthy();
    scrollTo.mockRestore();
    view.unmount();
  });
});
