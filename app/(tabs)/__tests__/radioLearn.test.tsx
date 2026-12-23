// The Learn tab in the fourth look (Kitchen radio): header, level sheet, feedback, tired, undo, the right new-word card with
// its four-column header, the shelf card, both speakers and buttons, long words, short screens.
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

describe('Learn tab in Kitchen radio', () => {
  let focusSpy: jest.SpyInstance;
  beforeEach(() => {
    focusSpy = jest.spyOn(TextInput.prototype, 'focus').mockImplementation(() => {});
  });
  afterEach(() => {
    focusSpy.mockRestore();
    mockWindow = { width: 390, height: 844, scale: 2, fontScale: 1 };
    mockItems = [MOTHER, LONG];
  });

  it('the header has four columns, a number with its label under it, and the progress with the word total', async () => {
    const view = await open('radio');
    expect(view.getByTestId('learn-level-chip')).toHaveTextContent(/A1/);
    const columns = [['due', '0', 'due'], ['new', '2', 'new'], ['done', '0', 'done'], ['xp', '0/50', 'XP']];
    for (const [id, value, label] of columns) {
      expect(view.getByTestId(`learn-count-${id}-value`)).toHaveTextContent(value);
      expect(view.getByTestId(`learn-count-${id}-label`)).toHaveTextContent(label);
      expect(flat(view.getByTestId(`learn-count-${id}-value`)).fontFamily).toBe('Bitter-Bold');
    }
    expect(view.getByText('2 words')).toBeTruthy();
    expect(view.getByTestId('learn-progress-fill')).toBeTruthy();
  });

  it('the level sheet and the feedback open', async () => {
    const view = await open('radio');
    fireEvent.press(view.getByTestId('learn-level-chip'));
    await flush();
    expect(view.getByTestId('level-row-A1')).toBeTruthy();
    fireEvent.press(view.getByLabelText(en.feedback.button));
    await flush();
    expect(view.getByTestId('feedback-modal')).toBeTruthy();
  });

  it('the header offers tired and undo and they do their job', async () => {
    (await open('radio')).unmount();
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

  it('radio: a word with its own picture shows it instead of the look picture, and it goes first on a short screen', async () => {
    const view = await open('radio');
    expect(view.getByTestId('word-art').findByType(RN.Image).props.source).toBe(WORD_ART.mother.source);
    expect(view.queryByTestId('look-art')).toBeNull();
    view.unmount();
    mockWindow = { width: 360, height: 520, scale: 2, fontScale: 1 };
    const small = await open('radio');
    expect(small.queryByTestId('word-art')).toBeNull();
    expect(small.queryByTestId('look-art')).toBeNull();
    expect(small.getByTestId('intro-learned')).toBeTruthy();
  });

  it('its own card with the shelf for a word without a picture, "New word" in red, the word green', async () => {
    mockItems = [{ ...MOTHER, id: 'zz-no-art' }];
    const view = await open('radio');
    expect(view.getByTestId('radio-word')).toBeTruthy();
    expect(view.queryByTestId('night-word')).toBeNull();
    expect(view.queryByTestId('word-art')).toBeNull();
    expect(view.getByTestId('look-art').findByType(RN.Image).props.source).toBe(LOOK_ART.radio.source);
    expect(flat(view.getByText('New word')).color).toBe('#A83A2C');
    expect(flat(view.getByTestId('intro-word')).color).toBe('#1F5A4A');
    expect(view.getByTestId('intro-word')).toHaveTextContent('madre');
    expect(view.getByTestId('intro-translation')).toHaveTextContent('mother');
    expect(view.getByTestId('intro-example')).toHaveTextContent('Es la madre.');
    expect(view.getByTestId('intro-example-translation')).toHaveTextContent('This is the mother.');
  });

  it('each button and each speaker does its own job', async () => {
    (await open('radio')).unmount();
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

  it('a long word gets a smaller font that fits without breaking', async () => {
    const view = await open('radio');
    const short = flat(view.getByTestId('intro-word')).fontSize as number;
    view.unmount();
    mockItems = [LONG];
    const long = await open('radio');
    const size = flat(long.getByTestId('intro-word')).fontSize as number;
    expect(size).toBeLessThan(short);
    expect(size * 0.6 * LONG.es.length).toBeLessThanOrEqual(390 - 80);
  });

  it('on a short screen or with a huge font the shelf shrinks and goes, word and buttons stay', async () => {
    mockItems = [{ ...MOTHER, id: 'zz-no-art' }];
    mockWindow = { width: 390, height: 760, scale: 2, fontScale: 1 };
    const small = await open('radio');
    expect(flat(small.getByTestId('look-art').findByType(RN.Image)).width as number).toBeLessThan(350);
    small.unmount();
    for (const win of [{ width: 360, height: 520, scale: 2, fontScale: 1 }, { width: 390, height: 700, scale: 2, fontScale: 2 }]) {
      mockWindow = win;
      const view = await open('radio');
      expect(view.queryByTestId('look-art')).toBeNull();
      expect(view.getByTestId('intro-word')).toHaveTextContent('madre');
      expect(view.getByTestId('intro-learned')).toBeTruthy();
      expect(view.getByTestId('intro-not-yet')).toBeTruthy();
      view.unmount();
    }
  });

  it('the two buttons: side by side and equal, outlined and filled; under each other with a huge font', async () => {
    const view = await open('radio');
    expect(flat(view.getByTestId('learn-dock-pair')).flexDirection).toBe('row');
    expect(flat(view.getByTestId('intro-not-yet'))).toMatchObject({ backgroundColor: '#FFFFFF', borderColor: '#1F5A4A', borderWidth: 2, borderRadius: 12 });
    expect(flat(view.getByTestId('intro-learned'))).toMatchObject({ backgroundColor: '#1F5A4A', borderRadius: 12 });
    view.unmount();
    mockWindow = { width: 390, height: 844, scale: 2, fontScale: 1.6 };
    expect(flat((await open('radio')).getByTestId('learn-dock-pair')).flexDirection).toBe('column');
  });

  it('the focused answer box has a green frame: yellow on white would not show', async () => {
    const view = await open('radio', false);
    fireEvent(view.UNSAFE_getByType(TextInput), 'focus');
    expect(flat(view.UNSAFE_getByType(TextInput))).toMatchObject({ borderColor: '#1F5A4A', borderWidth: 2 });
  });
});
