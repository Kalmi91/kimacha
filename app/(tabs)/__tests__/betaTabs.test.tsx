// Released tabs stay visible and Settings no longer offers feature switches.

jest.mock('expo-symbols', () => ({ SymbolView: () => null }));
jest.mock('expo-router', () => {
  const React = require('react');
  const { Text } = require('react-native');
  // Tabs mock: one line per Tabs.Screen, "<name>|<title>|hidden or shown" (href null = hidden).
  const Tabs = ({ children }: { children: React.ReactNode }) =>
    React.createElement(
      React.Fragment,
      null,
      React.Children.map(children, (c: React.ReactElement<any>) => {
        // like expo-router: a screen with both `href` and `tabBarButton` crashes the app at start
        if (c.props.options.href !== undefined && c.props.options.tabBarButton) {
          throw new Error(`${c.props.name}: Cannot use \`href\` and \`tabBarButton\` together.`);
        }
        return React.createElement(
          Text,
          { testID: `tab-${c.props.name}` },
          `${c.props.name}|${c.props.options.title}|${c.props.options.href === null ? 'hidden' : 'shown'}`
        );
      })
    );
  Tabs.Screen = function Screen() {
    return null;
  };
  return {
    Tabs,
    useRouter: () => ({ push: jest.fn(), navigate: jest.fn(), back: jest.fn() }),
    useFocusEffect: (cb: () => void) => {
      const { useEffect } = require('react');
      useEffect(cb, []);
    },
  };
});
jest.mock('expo-file-system', () => ({ File: jest.fn(), Paths: { cache: '' } }));
jest.mock('expo-sharing', () => ({}));
jest.mock('expo-document-picker', () => ({}));

import { render } from '@testing-library/react-native';

import { getDb } from '@/lib/database';
import { setLanguage } from '@/lib/i18n';
import { LearnerProvider, LearnerStore } from '@/lib/learner';
import { ThemeProvider } from '@/lib/ThemeContext';
import TabLayout from '../_layout';
import SettingsScreen from '../settings';
import { makeFlush } from '@/test-utils/flush';

jest.setTimeout(30000);

const flush = makeFlush(6);

afterEach(() => setLanguage('en'));

const tabLine = (view: ReturnType<typeof render>, name: string) => String(view.getByTestId(`tab-${name}`).props.children);

describe('tab bar: released features', () => {
  it('all three tabs and the existing tabs are shown in order, ignoring old saved switches', async () => {
    const db = getDb();
    const backup = JSON.parse(JSON.stringify(await db.exportAll()));
    backup.tables.user_meta[0].beta_flags = JSON.stringify({ practiceTab: false, sentenceTab: false, speechTab: false });
    await db.importAll(backup);
    const view = render(<ThemeProvider><TabLayout /></ThemeProvider>);
    await flush();
    expect(tabLine(view, 'practice')).toBe('practice|Practice|shown');
    expect(tabLine(view, 'sentences')).toBe('sentences|Sentences|shown');
    expect(tabLine(view, 'speak')).toBe('speak|Speaking|shown');
    for (const name of ['index', 'course', 'listening', 'stats', 'settings']) expect(tabLine(view, name)).toMatch(/\|shown$/);
    // the Exam tab is hidden from the tab bar (Kálmán, 2026-11-18)
    expect(tabLine(view, 'exam-tab')).toMatch(/\|hidden$/);
    const order = view.getAllByTestId(/^tab-/).map((n) => String(n.props.children).split('|')[0]);
    expect(order.filter((n) => n !== 'practice' && n !== 'sentences' && n !== 'listening' && n !== 'speak')).toEqual(['index', 'course', 'exam-tab', 'stats', 'community', 'settings']);
    // Grammar, Sentences, Speak, Exam, Practice, Stats: Practice comes after the tabs that teach (Kálmán, 2026-11-04)
    expect(order.indexOf('sentences')).toBe(order.indexOf('course') + 1);
    expect(order.indexOf('listening')).toBe(order.indexOf('sentences') + 1);
    expect(order.indexOf('speak')).toBe(order.indexOf('listening') + 1);
    expect(order.indexOf('practice')).toBe(order.indexOf('exam-tab') + 1);
    // the weekly leaderboard is on the Stats tab
    expect(order.indexOf('stats')).toBe(order.indexOf('practice') + 1);
    view.unmount();
  });

  it('Spanish titles', async () => {
    setLanguage('es');
    const view = render(<ThemeProvider><TabLayout /></ThemeProvider>);
    await flush();
    expect(tabLine(view, 'practice')).toBe('practice|Práctica|shown');
    expect(tabLine(view, 'sentences')).toBe('sentences|Frases|shown');
    expect(tabLine(view, 'speak')).toBe('speak|Hablar|shown');
    view.unmount();
  });
});

it('the Speaking tab is hidden while the language has nothing to speak about', async () => {
  await getDb().setOnboarding('en', 'de');
  const store = new LearnerStore();
  await store.actions.refresh(['direction']);
  const view = render(<LearnerProvider store={store}><ThemeProvider><TabLayout /></ThemeProvider></LearnerProvider>);
  await flush();
  expect(tabLine(view, 'speak')).toMatch(/\|hidden$/);
  expect(tabLine(view, 'listening')).toMatch(/\|shown$/);
  view.unmount();
  await getDb().setOnboarding('en', 'es');
});

describe.each(['classic', 'brand'] as const)('Settings palette %s', (palette) => {
  it.each(['en', 'es', 'hu', 'de'] as const)('has no Beta section or switches in %s', async (language) => {
    await getDb().setGrammarPalette(palette);
    setLanguage(language);
    const view = render(<ThemeProvider><SettingsScreen /></ThemeProvider>);
    await flush();
    expect(view.queryByTestId('settings-beta-title')).toBeNull();
    expect(view.queryAllByTestId(/^settings-beta-/)).toHaveLength(0);
    view.unmount();
  });
});
