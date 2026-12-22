// Findings of the independent review of the looks (slice 5): My mix without a look, bold in a mix, One line's footer,
// the status icons on a light strip.
jest.mock('@/lib/database', () => jest.requireActual('@/lib/database.web'));
jest.mock('@/lib/speech', () => require('@/test-utils/mocks').speechMock());
jest.mock('expo-router', () => require('@/test-utils/mocks').focusEffectRouterMock());
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, left: 0, right: 0, bottom: 0 }),
}));

const mockWords = [['mother', 'madre'], ['father', 'padre'], ['house', 'casa']].map(([en, es], i) => ({
  id: `rv-${i}`, en, es, exampleEn: `The ${en}.`, exampleEs: `La ${es}.`, kind: 'word' as const, section: 'Test', order: i,
}));
let mockItems: object[] = mockWords;
jest.mock('@/data/pcic', () => ({
  PCIC_LEVELS: ['A1'],
  PCIC_VIEW_LEVELS: ['A1'],
  pcicItemsForLevel: () => mockItems,
  findPcicItem: (id: string) => (mockItems as { id: string }[]).find((i) => i.id === id),
  levelOfItem: () => 'A1',
  setPcicTarget: () => {},
}));

import { act, fireEvent, render } from '@testing-library/react-native';
import * as RN from 'react-native';
import { TextInput } from 'react-native';
import { StatusBar } from 'expo-status-bar';

import { Text } from '@/components/KText';
import StatusBarStrip from '@/components/StatusBarStrip';
import { DEFAULT_SKIN_MIX, SKINS, type SkinMix } from '@/constants/Skins';
import { getDb } from '@/lib/database';
import { FLOW_GAME_ID } from '@/lib/learn/a1Flow';
import { RESUME_GAME_ID } from '@/lib/resumeRoute';
import { composeSkin } from '@/lib/skinTheme';
import { ThemeProvider } from '@/lib/ThemeContext';
import { makeFlush } from '@/test-utils/flush';
import PcicScreen from '../index';

jest.setTimeout(30000);
const flush = makeFlush(8);
const flat = (node: { props: { style?: unknown } }) => RN.StyleSheet.flatten(node.props.style as RN.ViewStyle) as Record<string, unknown>;

async function setSkin(skin: 'vonal' | 'mix', mix: Partial<SkinMix> = {}) {
  const db = getDb();
  await db.setGrammarPalette('brand');
  await db.setSkinMix({ ...DEFAULT_SKIN_MIX, ...mix });
  await db.setSkin(skin);
}

async function openLearn() {
  const db = getDb();
  await db.setOnboarding('en', 'es');
  await db.resetPcicCards();
  await db.resetGameProgress(RESUME_GAME_ID);
  await db.resetGameProgress(FLOW_GAME_ID);
  await db.setPcicLevel('A1');
  await db.setDailyNewLimit(10);
  await db.setIntroCard(true);
  const view = render(<ThemeProvider><PcicScreen /></ThemeProvider>);
  await flush();
  return view;
}

let focusSpy: jest.SpyInstance;
beforeEach(() => {
  focusSpy = jest.spyOn(TextInput.prototype, 'focus').mockImplementation(() => {});
  mockItems = mockWords;
});
afterEach(() => focusSpy.mockRestore());

describe('R3: a My mix has no look', () => {
  // Before this branch (fe2384bc) a mix had no soft shapes (useGrammarColors), so even with the Night font and colours:
  // the plain new-word card under the old header, in the Night font.
  it('the Night font in a mix keeps what it gave before the looks: the plain card under the old header', async () => {
    const skin = composeSkin('mix', { ...DEFAULT_SKIN_MIX, font: 'night', colors: 'night' }, 'brand');
    expect(skin.look).toBeUndefined();
    expect(skin.fonts).toEqual(SKINS.night.fonts);
    await setSkin('mix', { font: 'night', colors: 'night' });
    const view = await openLearn();
    expect(view.queryByTestId('learn-look-header')).toBeNull();
    expect(view.queryByTestId('night-word')).toBeNull();
    expect(view.getByTestId('learn-level-chip')).toBeTruthy();
    expect(view.getByTestId('intro-word')).toHaveTextContent('madre');
  });

  it('no part of a mix brings a look with it', () => {
    for (const font of ['night', 'vonal', 'edes', 'radio'] as const) {
      expect(composeSkin('mix', { ...DEFAULT_SKIN_MIX, font, shape: font, colors: font }, 'brand').look).toBeUndefined();
    }
  });
});

describe('R1: nested bold text in a mix', () => {
  const nestedBold = async () => {
    const view = render(<ThemeProvider><Text>a <Text style={{ fontWeight: '700' }}>bold</Text></Text></ThemeProvider>);
    await flush();
    return flat(view.getByText('bold'));
  };

  it('Sweet font with the dark-only Night colors takes the accent of the dark mode', async () => {
    await setSkin('mix', { font: 'edes', colors: 'night' });
    expect((await nestedBold()).color).toBe(SKINS.night.colors.dark!.a);
  });

  it('One line font in a mix still stands out in bold', async () => {
    await setSkin('mix', { font: 'vonal', colors: 'night' });
    expect((await nestedBold()).fontFamily).toBe('Jost-Bold');
  });
});

describe("R2: One line's footer covers nothing", () => {
  const FOOTER = 60;
  const layoutFooter = async (view: ReturnType<typeof render>) => {
    await act(async () => { fireEvent(view.getByTestId('learn-line-footer'), 'layout', { nativeEvent: { layout: { height: FOOTER } } }); });
  };

  it('matching window: Continue stands above the footer', async () => {
    await setSkin('vonal');
    const view = await openLearn();
    for (let i = 0; i < 3; i++) {
      await act(async () => { fireEvent.press(view.getByTestId('intro-learned')); });
      await flush();
    }
    for (const w of mockWords) {
      fireEvent.press(view.getByTestId(`match-tile-l-${w.id}`));
      fireEvent.press(view.getByTestId(`match-tile-r-${w.id}`));
    }
    await layoutFooter(view);
    let node = view.getByTestId('match-continue').parent;
    while (node && flat(node)?.position !== 'absolute') node = node.parent;
    expect(flat(node!).bottom).toBeGreaterThanOrEqual(FOOTER);
  });

  it('done screen: the content ends above the footer', async () => {
    mockItems = [];
    await setSkin('vonal');
    const view = await openLearn();
    await layoutFooter(view);
    let node = view.getByTestId('learn-line-footer').parent;
    while (node && (node.props.testID === 'learn-line-footer' || flat(node)?.backgroundColor === undefined)) node = node.parent;
    expect(flat(node!).paddingBottom).toBeGreaterThanOrEqual(FOOTER);
  });
});

describe('R4: the status icons follow the strip colour', () => {
  const icons = async (skin: 'vonal' | 'mix', mix: Partial<SkinMix> = {}) => {
    await setSkin(skin, mix);
    const view = render(<ThemeProvider><StatusBarStrip /></ThemeProvider>);
    await flush();
    return view.UNSAFE_getByType(StatusBar).props.style;
  };

  it('dark icons on a white or pink strip of a mix, light ones on a dark strip', async () => {
    expect(await icons('mix', { colors: 'vonal', font: 'gamer' })).toBe('dark');
    expect(await icons('mix', { colors: 'edes', font: 'gamer' })).toBe('dark');
    expect(await icons('mix', { colors: 'night', font: 'vonal' })).toBe('light');
    expect(await icons('mix', { colors: 'classic', font: 'edes' })).toBe('light');
  });
});
