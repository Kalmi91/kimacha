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

const MOTHER = { id: 'h20011', es: 'madre', en: 'mother', exampleEs: 'Es la madre.', exampleEn: 'This is the mother.', kind: 'word' as const, section: 'Test', order: 0 };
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

import { act, fireEvent, render, within } from '@testing-library/react-native';
import * as RN from 'react-native';
import { TextInput } from 'react-native';

import BeginnerCard from '@/components/learn/BeginnerCard';
import LookHeader, { lineScale } from '@/components/learn/LookHeader';
import en from '@/lib/i18n/en';
import Colors from '@/constants/Colors';
import { LOOK_ART } from '@/constants/lookArt';
import type { SkinId } from '@/constants/Skins';
import { getDb } from '@/lib/database';
import { FLOW_GAME_ID } from '@/lib/learn/a1Flow';
import { RESUME_GAME_ID } from '@/lib/resumeRoute';
import { FeedbackHeaderProvider } from '@/lib/feedbackHeader';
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
    const columns = [['due', '0', 'due'], ['new', '2', 'new'], ['done', '0', 'done'], ['xp', '0/50', 'XP']];
    for (const [id, value, label] of columns) {
      expect(view.getByTestId(`learn-count-${id}-value`)).toHaveTextContent(value);
      expect(view.getByTestId(`learn-count-${id}-label`)).toHaveTextContent(label);
    }
    expect(view.getByLabelText('due 0')).toBeTruthy();
    expect(view.getByLabelText('XP today: 0 of 50')).toBeTruthy();
    expect(view.queryByText('2 words')).toBeNull();
    expect(view.getByTestId('learn-progress')).toBeTruthy();
    expect(view.getByTestId('learn-progress-fill')).toBeTruthy();
  });

  it.each(LOOKS)('%s: the level and the four numbers are in one block', async (skin) => {
    const view = await open(skin);
    const row = view.getByTestId('learn-look-row');
    for (const id of ['learn-level-chip', 'learn-count-due-value', 'learn-count-new-value', 'learn-count-done-value', 'learn-count-xp-value']) {
      expect(within(row).getByTestId(id)).toBeTruthy();
    }
  });

  it('a long line shrinks to fit a narrow phone, a short one keeps its size, a large system font grows it a little', () => {
    const short = [{ value: '23', small: '', label: 'due' }, { value: '5', small: '', label: 'new' }, { value: '12', small: '', label: 'done' }, { value: '30', small: '/50', label: 'XP' }];
    const long = [{ value: '128', small: '', label: 'pendientes' }, { value: '15', small: '', label: 'nuevas' }, { value: '104', small: '', label: 'hechas' }, { value: '130 ✓', small: '', label: 'XP' }];
    expect(lineScale(268, 1, short)).toBe(1);
    expect(lineScale(268, 1, long)).toBeLessThan(1);
    expect(lineScale(240, 1, long)).toBeLessThan(lineScale(268, 1, long));
    expect(lineScale(600, 2, short)).toBe(1.15);
  });

  it.each(LOOKS)('%s: in the tabs the row goes into the header, around the title, and only the progress stays on the page', async (skin) => {
    (await open(skin)).unmount();
    const setOptions = jest.fn();
    const navigation = { setOptions };
    const title: React.ComponentProps<typeof FeedbackHeaderProvider>['title'] = (_props, row) => (row ? row(<RN.Text>Words</RN.Text>) : <RN.Text>plain</RN.Text>);
    const onLevel = jest.fn();
    const tab = (props: Partial<React.ComponentProps<typeof LookHeader>> = {}) => (
      <ThemeProvider>
        <FeedbackHeaderProvider navigation={navigation} title={title}>
          <LookHeader level="A1" onLevel={() => onLevel()} showTired={false} tired={false} onTired={() => {}} counts={{ due: 3, fresh: 2, done: 9, xp: 20 }} showCounts pct={40} {...props} />
        </FeedbackHeaderProvider>
      </ThemeProvider>
    );
    const page = render(tab());
    await flush();
    expect(page.queryByTestId('learn-level-chip')).toBeNull();
    expect(page.queryByTestId('learn-count-due')).toBeNull();
    // the thin line runs from edge to edge, right under the header
    expect(flat(page.getByTestId('learn-progress'))).toMatchObject({ height: 3, marginTop: -20, marginHorizontal: -20 });

    const calls = setOptions.mock.calls.length;
    page.rerender(tab());
    await flush();
    expect(setOptions).toHaveBeenCalledTimes(calls); // new callbacks alone do not touch the header

    const last = () => setOptions.mock.calls[setOptions.mock.calls.length - 1][0].headerTitle({ children: 'Words' });
    const header = render(<ThemeProvider>{last()}</ThemeProvider>);
    await flush();
    expect(header.getByText('Words')).toBeTruthy();
    expect(header.getByTestId('learn-count-due-value')).toHaveTextContent('3');
    expect(header.getByTestId('learn-count-xp-value')).toHaveTextContent('20/50');
    expect(header.queryByLabelText(en.pcic.undo)).toBeNull();
    fireEvent.press(header.getByTestId('learn-level-chip'));
    expect(onLevel).toHaveBeenCalledTimes(1);

    const onUndo = jest.fn();
    page.rerender(tab({ onUndo }));
    await flush();
    header.rerender(<ThemeProvider>{last()}</ThemeProvider>);
    fireEvent.press(header.getByLabelText(en.pcic.undo));
    expect(onUndo).toHaveBeenCalledTimes(1);
    header.unmount();

    page.unmount();
    expect(render(last()).getByText('plain')).toBeTruthy();
  });

  it('after the goal the XP shows a check mark in place of the goal', async () => {
    (await open('night')).unmount();
    const view = render(
      <ThemeProvider><LookHeader level="A1" onLevel={() => {}} showTired={false} tired={false} onTired={() => {}} counts={{ due: 0, fresh: 2, done: 9, xp: 63 }} showCounts /></ThemeProvider>,
    );
    await flush();
    expect(view.getByTestId('learn-count-xp-value')).toHaveTextContent('63 ✓');
    expect(view.queryByTestId('learn-progress')).toBeNull();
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
      <ThemeProvider><LookHeader level="A1" onLevel={() => {}} showTired tired={false} onTired={onTired} onUndo={onUndo} counts={{ due: 0, fresh: 2, done: 0, xp: 0 }} showCounts pct={0} /></ThemeProvider>,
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

  it.each([
    ['vonal', 'line-word', 'line'],
    ['edes', 'sweet-word', 'sweet'],
  ] as const)('%s: its own card and picture, no word picture', async (skin, card, look) => {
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
      <ThemeProvider><BeginnerCard sides={sides} itemId="h20011" target="es" colors={Colors.light} onLearned={onLearned} onNotYet={onNotYet} onDockHeight={() => {}} dockH={0} /></ThemeProvider>,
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
