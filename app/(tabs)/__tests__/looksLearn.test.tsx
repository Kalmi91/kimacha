// The Learn tab in the three looks: header, level sheet, feedback, tired, undo, the right new-word card with
// its picture, both speakers, both buttons, long words, short screens and a large system font.
jest.mock('@/lib/database', () => jest.requireActual('@/lib/database.web'));
jest.mock('@/lib/speech', () => require('@/test-utils/mocks').speechMock());
jest.mock('expo-router', () => require('@/test-utils/mocks').focusEffectRouterMock());
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, left: 0, right: 0, bottom: 0 }),
}));

let mockWindow = { width: 390, height: 844, scale: 2, fontScale: 1 };
jest.mock('react-native/Libraries/Utilities/useWindowDimensions', () => ({ __esModule: true, default: () => mockWindow }));

const MOTHER = { id: 'h6210', es: 'madre', en: 'mother', exampleEs: 'Es la madre.', exampleEn: 'This is the mother.', kind: 'word' as const, section: 'Test', order: 0 };
const LONG = { id: 'zz-long', es: 'electroencefalografista', en: 'EEG technician', exampleEs: 'Es electroencefalografista.', exampleEn: 'She is an EEG technician.', kind: 'word' as const, section: 'Test', order: 1 };
let mockItems: object[] = [MOTHER, LONG];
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

import BeginnerCard from '@/components/learn/BeginnerCard';
import LookHeader from '@/components/learn/LookHeader';
import en from '@/lib/i18n/en';
import Colors from '@/constants/Colors';
import { LOOK_ART } from '@/constants/lookArt';
import { WORD_ART } from '@/data/wordArt';
import type { SkinId } from '@/constants/Skins';
import { getDb } from '@/lib/database';
import { FLOW_GAME_ID } from '@/lib/learn/a1Flow';
import { RESUME_GAME_ID } from '@/lib/resumeRoute';
import { speak } from '@/lib/speech';
import { ThemeProvider } from '@/lib/ThemeContext';
import { makeFlush } from '@/test-utils/flush';
import PcicScreen from '../index';

jest.setTimeout(30000);
const flush = makeFlush(8);
const flat = (node: { props: { style?: unknown } }) => RN.StyleSheet.flatten(node.props.style as RN.ViewStyle) as Record<string, unknown>;

async function open(skin: SkinId, intro = true) {
  const db = getDb();
  await db.setOnboarding('en', 'es');
  await db.resetPcicCards();
  await db.resetGameProgress(RESUME_GAME_ID);
  await db.resetGameProgress(FLOW_GAME_ID);
  await db.setPcicLevel('A1');
  await db.setIntroCard(intro);
  await db.setGrammarPalette('brand');
  await db.setSkin(skin);
  const view = render(<ThemeProvider><PcicScreen /></ThemeProvider>);
  await flush();
  return view;
}

const LOOKS: SkinId[] = ['night', 'vonal', 'edes'];

describe('Learn tab in the three looks', () => {
  let focusSpy: jest.SpyInstance;
  beforeEach(() => {
    focusSpy = jest.spyOn(TextInput.prototype, 'focus').mockImplementation(() => {});
  });
  afterEach(() => {
    focusSpy.mockRestore();
    mockWindow = { width: 390, height: 844, scale: 2, fontScale: 1 };
    mockItems = [MOTHER, LONG];
  });

  it.each(LOOKS)('%s: header shows the numbers, the progress and the level', async (skin) => {
    const view = await open(skin);
    expect(view.getByTestId('learn-level-chip')).toHaveTextContent(/A1/);
    expect(view.getByTestId('learn-look-header')).toBeTruthy();
    expect(view.getByText(/due 0/)).toBeTruthy();
    expect(view.getByText(/new \d+/)).toBeTruthy();
    expect(view.getByText(/done 0/)).toBeTruthy();
    expect(view.getByText('2 words')).toBeTruthy();
    expect(view.getByText('XP 0/50')).toBeTruthy();
    expect(view.getByTestId('learn-progress')).toBeTruthy();
    expect(view.getByTestId('learn-progress-fill')).toBeTruthy();
  });

  it.each(LOOKS)('%s: the level sheet and the feedback open', async (skin) => {
    const view = await open(skin);
    fireEvent.press(view.getByTestId('learn-level-chip'));
    await flush();
    expect(view.getByTestId('level-row-A1')).toBeTruthy();
    fireEvent.press(view.getByLabelText(en.feedback.button));
    await flush();
    expect(view.getByTestId('feedback-modal')).toBeTruthy();
  });

  it.each(LOOKS)('%s: the header offers tired and undo and they do their job', async (skin) => {
    (await open(skin)).unmount();
    const onTired = jest.fn();
    const onUndo = jest.fn();
    const view = render(
      <ThemeProvider><LookHeader level="A1" onLevel={() => {}} showTired tired={false} onTired={onTired} onUndo={onUndo} feedback={null} counts={{ total: 2, due: 0, fresh: 2, done: 0, xp: 0 }} showCounts pct={0} /></ThemeProvider>,
    );
    await flush();
    fireEvent.press(view.getByTestId('learn-tired'));
    fireEvent.press(view.getByLabelText(en.pcic.undo));
    expect([onTired.mock.calls.length, onUndo.mock.calls.length]).toEqual([1, 1]);
  });

  it.each(LOOKS)('%s: undo appears after a graded card', async (skin) => {
    const view = await open(skin, false);
    fireEvent.changeText(view.UNSAFE_getByType(TextInput), 'madre');
    fireEvent.press(view.getByTestId('learn-docked-action'));
    await flush();
    await act(async () => { fireEvent.press(view.getByTestId('learn-docked-action')); });
    await flush();
    expect(view.getByLabelText(en.pcic.undo)).toBeTruthy();
  });

  it('night keeps its rooftop card and word picture, buttons side by side', async () => {
    const view = await open('night');
    expect(view.getByTestId('night-word')).toBeTruthy();
    expect(view.getByTestId('word-art')).toBeTruthy();
    expect(view.queryByTestId('look-art')).toBeNull();
    expect(flat(view.getByTestId('learn-dock-pair')).flexDirection).toBe('row');
  });

  it.each(['vonal', 'edes'] as const)('%s: a word with its own picture shows it instead of the look picture, and it goes first on a short screen', async (skin) => {
    const view = await open(skin);
    expect(view.getByTestId('word-art').findByType(RN.Image).props.source).toBe(WORD_ART.mother.source);
    expect(view.queryByTestId('look-art')).toBeNull();
    view.unmount();
    mockWindow = { width: 360, height: 520, scale: 2, fontScale: 1 };
    const small = await open(skin);
    expect(small.queryByTestId('word-art')).toBeNull();
    expect(small.queryByTestId('look-art')).toBeNull();
    expect(small.getByTestId('intro-learned')).toBeTruthy();
  });

  it.each([
    ['vonal', 'line-word', 'line'],
    ['edes', 'sweet-word', 'sweet'],
  ] as const)('%s: its own card, and its own picture for a word without one', async (skin, card, look) => {
    mockItems = [{ ...MOTHER, id: 'zz-no-art' }];
    const view = await open(skin);
    expect(view.getByTestId(card)).toBeTruthy();
    expect(view.queryByTestId('night-word')).toBeNull();
    expect(view.queryByTestId('word-art')).toBeNull();
    expect(view.getByTestId('look-art').findByType(RN.Image).props.source).toBe(LOOK_ART[look].source);
    expect(view.getByTestId('intro-word')).toHaveTextContent('madre');
    expect(view.getByTestId('intro-translation')).toHaveTextContent('mother');
    expect(view.getByTestId('intro-example')).toHaveTextContent('Es la madre.');
    expect(view.getByTestId('intro-example-translation')).toHaveTextContent('This is the mother.');
  });

  it.each(LOOKS)('%s: each button and each speaker does its own job', async (skin) => {
    (await open(skin)).unmount();
    const onLearned = jest.fn();
    const onNotYet = jest.fn();
    const sides = { word: 'madre', translation: 'mother', example: { text: 'Es la madre.', translation: 'This is the mother.' } };
    const view = render(
      <ThemeProvider><BeginnerCard sides={sides} itemId="h6210" target="es" colors={Colors.light} onLearned={onLearned} onNotYet={onNotYet} onDockHeight={() => {}} dockH={0} /></ThemeProvider>,
    );
    await flush();
    fireEvent.press(view.getByTestId('intro-not-yet'));
    expect([onNotYet.mock.calls.length, onLearned.mock.calls.length]).toEqual([1, 0]);
    fireEvent.press(view.getByTestId('intro-learned'));
    expect([onNotYet.mock.calls.length, onLearned.mock.calls.length]).toEqual([1, 1]);
    (speak as jest.Mock).mockClear();
    fireEvent.press(view.getByTestId('intro-speak-word'));
    fireEvent.press(view.getByTestId('intro-speak-example'));
    expect((speak as jest.Mock).mock.calls.map((c) => c[0])).toEqual(['madre', 'Es la madre.']);
  });

  it.each(['vonal', 'edes'] as const)('%s: a long word gets a smaller font that fits without breaking', async (skin) => {
    const view = await open(skin);
    const short = flat(view.getByTestId('intro-word')).fontSize as number;
    view.unmount();
    mockItems = [LONG];
    const long = await open(skin);
    const size = flat(long.getByTestId('intro-word')).fontSize as number;
    expect(size).toBeLessThan(short);
    expect(size * 0.5 * LONG.es.length).toBeLessThanOrEqual(390 - 40);
  });

  it.each(['vonal', 'edes'] as const)('%s on a short screen or with a huge font: the picture goes, word and buttons stay', async (skin) => {
    for (const win of [{ width: 360, height: 520, scale: 2, fontScale: 1 }, { width: 390, height: 700, scale: 2, fontScale: 2 }]) {
      mockWindow = win;
      const view = await open(skin);
      expect(view.queryByTestId('look-art')).toBeNull();
      expect(view.queryByTestId('word-art')).toBeNull();
      expect(view.getByTestId('intro-word')).toHaveTextContent('madre');
      expect(view.getByTestId('intro-learned')).toBeTruthy();
      expect(view.getByTestId('intro-not-yet')).toBeTruthy();
      view.unmount();
    }
  });

  it.each(LOOKS)('%s: with a huge system font the two buttons stand under each other', async (skin) => {
    mockWindow = { width: 390, height: 844, scale: 2, fontScale: 1.6 };
    const view = await open(skin);
    expect(flat(view.getByTestId('learn-dock-pair')).flexDirection).toBe('column');
  });

  it('an old look has no new header', async () => {
    const view = await open('gamer');
    expect(view.queryByTestId('learn-look-header')).toBeNull();
    expect(view.queryByTestId('look-art')).toBeNull();
    expect(view.queryByTestId('learn-dock-pair')).toBeNull();
  });
});
