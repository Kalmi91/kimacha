// User feedback: "I want it to be the same everywhere, like on Speaking". Every tab has the same small header title (the navigator's),
// the progress bar is one continuous bar on every screen, and the Words tab does not say how many words the level has.
// These tests keep it that way, for the four looks, the other themes and the classic palette.
jest.mock('@/lib/database', () => jest.requireActual('@/lib/database.web'));
jest.mock('@/lib/buildFlavor', () => ({ IS_PLAY_BUILD: false, FEEDBACK_URL: 'https://example.test/feedback' }));
jest.mock('@/lib/cloud/useHasSession', () => ({ useHasSession: () => true }));
jest.mock('expo-symbols', () => ({ SymbolView: () => null }));
jest.mock('@/lib/speech', () => require('@/test-utils/mocks').speechMock());
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, left: 0, right: 0, bottom: 0 }) }));

type Opts = Record<string, unknown>;
const captured: { screenOptions?: Opts; screens: { name: string; options: Opts }[] } = { screens: [] };
jest.mock('expo-router', () => {
  const React = require('react');
  const Tabs = (props: { screenOptions: Opts; children: React.ReactNode }) => {
    captured.screenOptions = props.screenOptions;
    captured.screens = React.Children.toArray(props.children).map((c: React.ReactElement<{ name: string; options: Opts }>) => ({ name: c.props.name, options: c.props.options }));
    return null;
  };
  Tabs.Screen = function Screen() {
    return null;
  };
  return { ...require('@/test-utils/mocks').focusEffectRouterMock(), Tabs };
});

const mockItems = [0, 1, 2].map((n) => ({ id: `w${n}`, es: `palabra${n}`, en: `word${n}`, exampleEs: 'Una palabra.', exampleEn: 'One word.', kind: 'word' as const, section: 'Test', order: n }));
jest.mock('@/data/pcic', () => ({
  PCIC_LEVELS: ['A1'],
  PCIC_VIEW_LEVELS: ['A1'],
  pcicItemsForLevel: () => mockItems,
  findPcicItem: (id: string) => mockItems.find((i) => i.id === id),
  levelOfItem: () => 'A1',
  setPcicTarget: () => {},
}));

import fs from 'fs';
import path from 'path';
import { render } from '@testing-library/react-native';
import { StyleSheet, type ViewStyle } from 'react-native';

import TabLayout from '../_layout';
import PcicScreen from '../index';
import { ProgressBar } from '@/components/grammar/Themed';
import { SKINS, type SkinId } from '@/constants/Skins';
import { getDb } from '@/lib/database';
import { t } from '@/lib/i18n';
import { ThemeProvider } from '@/lib/ThemeContext';
import { makeFlush } from '@/test-utils/flush';

jest.setTimeout(30000);
const flush = makeFlush(8);
const ALL = Object.keys(SKINS) as SkinId[];
const LOOKS: SkinId[] = ['night', 'vonal', 'edes', 'radio', 'verseny', 'nepi'];

async function useSkinId(skin: SkinId) {
  await getDb().setGrammarPalette(skin === 'classic' ? 'classic' : 'brand');
  await getDb().setSkin(skin);
}

const ROOT = path.resolve(__dirname, '..', '..', '..');
function sources(dir: string): string[] {
  return fs.readdirSync(path.join(ROOT, dir), { withFileTypes: true }).flatMap((e) => {
    const rel = `${dir}/${e.name}`;
    if (e.isDirectory()) return e.name === '__tests__' ? [] : sources(rel);
    return /\.tsx?$/.test(e.name) ? [rel] : [];
  });
}
const read = (f: string) => fs.readFileSync(path.join(ROOT, f), 'utf8');

describe('one header on every tab', () => {
  it.each(ALL)('%s: no tab hides, restyles or replaces the shared header', async (skin) => {
    await useSkinId(skin);
    const view = render(<ThemeProvider><TabLayout /></ThemeProvider>);
    await flush();
    expect(captured.screens.length).toBeGreaterThan(8);
    expect(captured.screenOptions?.headerShown).not.toBe(false);
    for (const { name, options } of captured.screens) {
      expect({ name, header: Object.keys(options).filter((k) => k.startsWith('header')) }).toEqual({ name, header: [] });
      expect({ name, title: typeof options.title }).toEqual({ name, title: 'string' });
    }
    view.unmount();
  });

  // The hidden Exam tab is opened from Learn and Statistics only and keeps its page heading.
  const tabFiles = [...sources('app/(tabs)').filter((f) => !/_layout|exam-tab/.test(f)), 'components/learn/PcicCardView.tsx', 'components/learn/LookHeader.tsx', 'components/board/BoardScreen.tsx', ...sources('components/speech')];

  it('no tab writes its own title into the page, and the feedback button sits in the header', () => {
    const own = tabFiles.filter((f) => />\s*\{(s|t\(\))\.tabs\.\w+\}\s*</.test(read(f)));
    const inline = tabFiles.filter((f) => /<ScreenFeedback[^>]*placement="inline"/.test(read(f)));
    expect({ own, inline }).toEqual({ own: [], inline: [] });
  });
});

describe('one progress bar', () => {
  const bar = (done: number, total: number) => (
    <ThemeProvider>
      <ProgressBar testID="bar" pct={(done / total) * 100} brutalStyle={{ height: 30 }} trackStyle={{ height: 30 }} trackProps={{ testID: 'bar' }} trackColor="#eee" fillColor="#00f" />
    </ThemeProvider>
  );
  const style = (node: { props: { style?: unknown } }) => StyleSheet.flatten(node.props.style as ViewStyle) as ViewStyle;

  it.each(ALL)('%s: one track, and the fill grows with every single step', async (skin) => {
    await useSkinId(skin);
    const view = render(bar(0, 40));
    await flush();
    let last = -1;
    for (let done = 0; done <= 40; done++) {
      view.rerender(bar(done, 40));
      const width = parseFloat(String(style(view.getByTestId('bar-fill')).width));
      expect(width).toBeCloseTo(done * 2.5);
      expect(width).toBeGreaterThan(last);
      last = width;
    }
    expect(view.queryByTestId('bar-0')).toBeNull();
    // the theme sets the height, not the screen
    expect(style(view.getByTestId('bar')).height).toBe(skin === 'classic' ? 8 : SKINS[skin].shape.barHeight ?? 10);
    // a screen's flex: 1 in a column must not stretch it (the story's bar was three times as thick)
    if (skin !== 'classic') expect(style(view.getByTestId('bar')).maxHeight).toBe(SKINS[skin].shape.barHeight ?? 10);
    view.unmount();
  });

  it('no screen draws a bar of blocks', () => {
    const blocks = [...sources('app'), ...sources('components')].filter((f) => /SegmentBar|segmentsFilled|<ProgressBar[^>]*\ssegments=/.test(read(f)));
    expect(blocks).toEqual([]);
  });
});

describe('the Words tab', () => {
  it.each([...LOOKS, 'brutal', 'classic'] as SkinId[])('%s: the counts are there, the number of words in the level is not', async (skin) => {
    const db = getDb();
    await db.setOnboarding('en', 'es');
    await db.resetPcicCards();
    await db.setPcicLevel('A1');
    await useSkinId(skin);
    const view = render(<ThemeProvider><PcicScreen /></ThemeProvider>);
    await flush();
    expect(view.getByTestId('learn-level-chip')).toBeTruthy();
    expect(view.getByTestId('learn-progress-fill')).toBeTruthy();
    expect(view.queryByText(t().pcic.badgeTotal(mockItems.length))).toBeNull();
    expect(view.queryByText(/^\d+ words$/)).toBeNull();
    view.unmount();
  });
});
