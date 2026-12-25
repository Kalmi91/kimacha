// The Grammar tab in a laptop browser: the lessons in a card grid beside a panel with the next lesson, the progress and the
// tests, in both skins. A phone and a small window keep the one column. Mock pattern: courseLayout.test.tsx.
jest.mock('expo-speech', () => ({
  speak: jest.fn(),
  stop: jest.fn(),
  getAvailableVoicesAsync: jest.fn(async () => []),
}));
jest.mock('expo-router', () => ({
  useRouter: () => ({ back: jest.fn(), push: jest.fn() }),
  usePathname: () => '/grammar',
  useFocusEffect: (cb: () => void) => {
    const { useEffect } = require('react');
    useEffect(cb, []);
  },
}));
let mockWindow = { width: 1440, height: 900, scale: 1, fontScale: 1 };
jest.mock('react-native/Libraries/Utilities/useWindowDimensions', () => ({ __esModule: true, default: () => mockWindow }));

import { fireEvent, render, screen, within } from '@testing-library/react-native';
import { Platform, StyleSheet } from 'react-native';

import { getDb } from '@/lib/database.web';
import GrammarSyllabusScreen from '@/app/(tabs)/course';
import { WideColumn } from '@/components/WideColumn';
import { ThemeProvider } from '@/lib/ThemeContext';
import { makeFlush } from '@/test-utils/flush';
import { resetGrammarTabLevel } from '@/test-utils/grammarTab';

const flush = makeFlush(8);
(window as unknown as { location: unknown }).location = { search: '', hostname: 'localhost', pathname: '/' };

const PANEL_PARTS = ['grammar-next-lesson', 'grammar-overall', 'grammar-test-row-A1', 'big-test-card'];

describe.each([
  ['neo-brutalist', 'brand'],
  ['classic', 'classic'],
] as const)('grammar tab on a laptop (%s list)', (_name, palette) => {
  let os: { restore(): void };
  beforeEach(async () => {
    os = jest.replaceProperty(Platform, 'OS', 'web');
    mockWindow = { width: 1440, height: 900, scale: 1, fontScale: 1 };
    const db = getDb();
    await db.setOnboarding('en', 'es');
    (db as unknown as { __setLevelForTest(l: string): void }).__setLevelForTest('A1');
    await resetGrammarTabLevel(db);
    await db.setGrammarPalette(palette);
  });
  afterEach(() => os.restore());

  const open = async () => {
    render(
      <ThemeProvider>
        <WideColumn>
          <GrammarSyllabusScreen />
        </WideColumn>
      </ThemeProvider>
    );
    await flush();
  };

  it('the progress and the tests stand in the panel, the lessons beside it in a grid', async () => {
    await open();
    const panel = within(screen.getByTestId('grammar-side-panel'));
    const lessons = within(screen.getByTestId('grammar-lessons-pane'));
    for (const id of PANEL_PARTS) {
      expect(panel.getByTestId(id)).toBeTruthy();
      expect(lessons.queryByTestId(id)).toBeNull();
    }
    expect(lessons.getByTestId('grammar-level-buttons')).toBeTruthy();
    expect(lessons.getByTestId('grammar-search-input')).toBeTruthy();
    let box = lessons.getAllByTestId(/^grammar-topic-/)[0].parent;
    while (box && (StyleSheet.flatten(box.props.style) as { display?: string } | undefined)?.display !== 'grid') box = box.parent;
    expect(box).toBeTruthy();
  });

  it('a search leaves the panel and the level buttons in place, and a level button ends it', async () => {
    await open();
    fireEvent.changeText(screen.getByTestId('grammar-search-input'), 'pres');
    await flush();
    for (const id of PANEL_PARTS) expect(screen.getByTestId(id)).toBeTruthy();
    fireEvent.press(screen.getByTestId('grammar-level-A2'));
    await flush();
    expect(screen.getByTestId('grammar-search-input').props.value).toBe('');
    expect(screen.getByTestId('grammar-topic-futuro-simple')).toBeTruthy();
  });

  it.each([
    ['web', 1000],
    ['web', 412],
    ['android', 1440],
  ] as const)('%s, %i px wide: one column', async (platform, width) => {
    os.restore();
    os = jest.replaceProperty(Platform, 'OS', platform);
    mockWindow = { width, height: 900, scale: 1, fontScale: 1 };
    await open();
    expect(screen.queryByTestId('grammar-side-panel')).toBeNull();
    expect(screen.getByTestId('grammar-overall')).toBeTruthy();
  });
});
