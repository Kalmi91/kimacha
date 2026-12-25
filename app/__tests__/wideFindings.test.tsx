// The findings on the laptop pictures of the three looks: the scroll bar at the window's edge, the buttons under the
// card, the revealed answer in two columns, the grade pair, line icons, and the line length of a lesson.
jest.mock('@/lib/database', () => jest.requireActual('@/lib/database.web'));
jest.mock('@/lib/speech', () => require('@/test-utils/mocks').speechMock());
jest.mock('expo-router', () => require('@/test-utils/mocks').focusEffectRouterMock());
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, left: 0, right: 0, bottom: 0 }) }));
jest.mock('expo-symbols', () => {
  const { View } = require('react-native');
  return { SymbolView: () => <View testID="line-icon" /> };
});
jest.mock('expo-symbols/androidWeights/light', () => ({ __esModule: true, default: { name: 'light', font: 0 } }));

let mockWindow = { width: 1440, height: 900, scale: 1, fontScale: 1 };
jest.mock('react-native/Libraries/Utilities/useWindowDimensions', () => ({ __esModule: true, default: () => mockWindow }));

const MOTHER = { id: 'h6210', es: 'madre', en: 'mother', exampleEs: 'Es la madre.', exampleEn: 'This is the mother.', kind: 'word' as const, section: 'Test', order: 0 };
jest.mock('@/data/pcic', () => ({
  PCIC_LEVELS: ['A1'],
  PCIC_VIEW_LEVELS: ['A1'],
  pcicItemsForLevel: () => [MOTHER],
  findPcicItem: () => MOTHER,
  levelOfItem: () => 'A1',
  setPcicTarget: () => {},
}));

import { act, fireEvent, render, within } from '@testing-library/react-native';
import { Platform, StyleSheet, TextInput, type ViewStyle } from 'react-native';

import PcicScreen from '@/app/(tabs)/index';
import FeedbackModal from '@/components/FeedbackModal';
import LessonBody from '@/components/grammar/LessonBody';
import DoneBadge from '@/components/DoneBadge';
import BeginnerCard from '@/components/learn/BeginnerCard';
import SentenceGradeRow from '@/components/learn/SentenceGradeRow';
import SpeakButton from '@/components/SpeakButton';
import { WideColumn } from '@/components/WideColumn';
import Colors from '@/constants/Colors';
import type { SkinId } from '@/constants/Skins';
import { getDb } from '@/lib/database';
import { FLOW_GAME_ID } from '@/lib/learn/a1Flow';
import { RESUME_GAME_ID } from '@/lib/resumeRoute';
import { ThemeProvider } from '@/lib/ThemeContext';
import { widenScrollers } from '@/lib/wideScroll';
import { makeFlush } from '@/test-utils/flush';

jest.setTimeout(30000);
const flush = makeFlush(8);
const style = (n: { props: { style?: unknown } }) => (StyleSheet.flatten(n.props.style as ViewStyle) ?? {}) as ViewStyle & Record<string, unknown>;

(window as unknown as { location: unknown }).location = { search: '', hostname: 'localhost', pathname: '/' };
let os: { restore(): void };
let focusSpy: jest.SpyInstance;
beforeEach(() => {
  os = jest.replaceProperty(Platform, 'OS', 'web');
  focusSpy = jest.spyOn(TextInput.prototype, 'focus').mockImplementation(() => {});
  mockWindow = { width: 1440, height: 900, scale: 1, fontScale: 1 };
});
afterEach(() => {
  focusSpy.mockRestore();
  os.restore();
});

async function open(skin: SkinId, node: React.ReactElement) {
  await getDb().setSkin(skin);
  const view = render(<ThemeProvider>{node}</ThemeProvider>);
  await flush();
  return view;
}

const sides = { word: 'madre', translation: 'mother' };
const card = (
  <WideColumn>
    <BeginnerCard sides={sides} itemId="h6210" target="es" colors={Colors.light} onLearned={() => {}} onNotYet={() => {}} onDockHeight={() => {}} dockH={70} />
  </WideColumn>
);

describe('F1: the scroll bar of a wide window', () => {
  const el = (left: number, width: number) => ({ style: {} as Record<string, string>, getBoundingClientRect: () => ({ left, right: left + width, width }), clientWidth: width, paddingLeft: 0, paddingRight: 0 });

  it('a scroller as wide as the column is stretched to the content area, its content stays where it was', () => {
    const scroller = el(360, 720);
    const restore = widenScrollers(el(360, 720), el(220, 1000), [scroller]);
    expect(scroller.style).toMatchObject({ marginLeft: '-140px', width: '1000px', paddingLeft: '140px', paddingRight: '140px', alignSelf: 'flex-start' });
    restore();
    expect(scroller.style.width).toBe('');
  });

  it('a small inner scroller is left alone', () => {
    const scroller = el(400, 200);
    widenScrollers(el(360, 720), el(220, 1000), [scroller]);
    expect(scroller.style).toEqual({});
  });
});

describe('F2: the buttons sit right under the card', () => {
  it.each(['night', 'vonal', 'edes'] as const)('%s wide: the bar is in the flow, 24-32 px under the card', async (skin) => {
    const view = await open(skin, card);
    const dock = style(view.getByTestId('learn-dock'));
    expect(dock.position).toBe('relative');
    const gap = Number(dock.marginTop ?? 0) + Number(dock.paddingTop ?? 0);
    expect(gap).toBeGreaterThanOrEqual(24);
    expect(gap).toBeLessThanOrEqual(32);
  });

  it('phone: docked at the bottom as before', async () => {
    mockWindow = { width: 390, height: 844, scale: 2, fontScale: 1 };
    const view = await open('night', card);
    expect(style(view.getByTestId('learn-dock')).position).toBe('absolute');
  });

  it('sweet wide: the card is not pushed to the middle', async () => {
    const view = await open('edes', card);
    expect(style(view.getByTestId('sweet-word')).flexGrow).toBe(0);
  });
});

describe('F3: the revealed answer of a wide window', () => {
  const answer = async (skin: SkinId) => {
    const db = getDb();
    await db.setOnboarding('en', 'es');
    await db.resetPcicCards();
    await db.resetGameProgress(RESUME_GAME_ID);
    await db.resetGameProgress(FLOW_GAME_ID);
    await db.setPcicLevel('A1');
    await db.setIntroCard(false);
    const view = await open(skin, <PcicScreen />);
    fireEvent.changeText(view.UNSAFE_getByType(TextInput), 'madre');
    await act(async () => { fireEvent.press(view.getByTestId('learn-docked-action')); });
    await flush();
    return view;
  };

  it('the question is left, the answer right', async () => {
    const view = await answer('night');
    expect(style(view.getByTestId('learn-card-columns')).flexDirection).toBe('row');
    expect(view.getByTestId('pcic-grades')).toBeTruthy();
  });

  it('the grade buttons and the leave-out link stand under the question, so a usual word fits a 720 px high window', async () => {
    const view = await answer('night');
    const left = within(view.getByTestId('learn-card-question'));
    expect(left.getByTestId('pcic-grades')).toBeTruthy();
    expect(left.getByTestId('learn-dont-learn')).toBeTruthy();
    expect(left.queryByTestId('pcic-result-box')).toBeNull();
    expect(view.getByTestId('pcic-result-box')).toBeTruthy();
  });

  it('phone: one under the other', async () => {
    mockWindow = { width: 390, height: 844, scale: 2, fontScale: 1 };
    const view = await answer('night');
    expect(style(view.getByTestId('learn-card-columns')).flexDirection).toBeUndefined();
  });
});

describe('F4: Knew it is the filled button, Did not know the quiet one', () => {
  const fills = (node: { findAll: (f: (n: { props: { style?: unknown } }) => boolean) => { props: { style?: unknown } }[] }) =>
    node.findAll((n) => !!n.props.style && style(n).borderWidth !== undefined && !!style(n).backgroundColor).map((n) => style(n))[0];

  it.each([['vonal', '#15171C', '#FFFFFF'], ['edes', '#B5135B', '#FFFFFF']] as const)('%s', async (skin, filled, quiet) => {
    const view = await open(skin, <SentenceGradeRow colors={Colors.light} result="wrong" onOverride={() => {}} />);
    expect(fills(view.getByTestId('sentence-grade-good'))).toMatchObject({ backgroundColor: filled });
    const again = fills(view.getByTestId('sentence-grade-again'));
    expect(again.backgroundColor).toBe(quiet);
    expect(again.borderColor).toBe(filled);
  });
});

describe('F5: line icons in the three looks', () => {
  it.each(['night', 'vonal', 'edes'] as const)('%s: speaker and feedback', async (skin) => {
    const view = await open(
      skin,
      <>
        <SpeakButton testID="spk" onPress={() => {}} />
        <FeedbackModal placement="header" level="A1" languagePair="en-es" currentCard="x" />
      </>,
    );
    expect(view.queryByText('🔊')).toBeNull();
    expect(view.queryByText('💬')).toBeNull();
    expect(view.getAllByTestId('line-icon')).toHaveLength(2);
  });

  it('an old look keeps its own', async () => {
    const view = await open('csillampony', <SpeakButton onPress={() => {}} />);
    expect(view.getByText('🔊')).toBeTruthy();
  });
});

describe('the done badge', () => {
  it.each(['vonal', 'edes'] as const)('%s: the check mark is visible on the filled square', async (skin) => {
    const view = await open(skin, <DoneBadge />);
    // the mark is the two drawn sides of one box (components/CheckMark.tsx)
    const mark = view.UNSAFE_root.findAll((n) => typeof n.type === 'string' && style(n).borderRightWidth === 12);
    expect(mark.map((n) => style(n).borderColor)).toEqual(['#FFFFFF']);
  });
});

describe('F6: a lesson line is not longer than 640 px', () => {
  const blocks = [{ kind: 'text' as const, text: { en: 'A long explanation.', es: 'x', hu: 'x', de: 'x' } }];
  const body = <WideColumn><LessonBody blocks={blocks as never} contentLang="en" learnedLang="es" /></WideColumn>;

  it('wide', async () => {
    const view = await open('night', body);
    expect(style(view.getByTestId('lesson-reading')).maxWidth).toBe(640);
  });

  it('phone: no cap', async () => {
    mockWindow = { width: 390, height: 844, scale: 2, fontScale: 1 };
    const view = await open('night', body);
    expect(style(view.getByTestId('lesson-reading')).maxWidth).toBeUndefined();
  });
});
