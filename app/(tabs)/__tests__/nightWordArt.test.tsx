// Look E, first slice: every skin's A1 new-word and recall card shows the word's picture (night: or the default rooftop scene);
// a question before the answer never shows it, the revealed answer shows the word's own picture (A2: only night),
// and a short screen takes the picture away first.
jest.mock('@/lib/database', () => jest.requireActual('@/lib/database.web'));
jest.mock('@/lib/speech', () => require('@/test-utils/mocks').speechMock());
jest.mock('expo-router', () => require('@/test-utils/mocks').focusEffectRouterMock());
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, left: 0, right: 0, bottom: 0 }),
}));

let mockWindow = { width: 412, height: 915, scale: 2, fontScale: 1 };
jest.mock('react-native/Libraries/Utilities/useWindowDimensions', () => ({ __esModule: true, default: () => mockWindow }));

const CAT = { id: 'h6561', es: 'gato', en: 'cat', exampleEs: 'El gato duerme.', exampleEn: 'The cat sleeps.', kind: 'word' as const, section: 'Test', order: 0 };
const mockPhoto = { source: 4242, width: 400, height: 300, author: 'A', license: 'CC0', sourceUrl: 'https://example.org', cropped: false };
let mockFirst: object | null = null;
let mockLevel = 'A1';
const NO_ART = { id: 'zz-no-art', es: 'vida', en: 'life', exampleEs: 'La vida es bonita.', exampleEn: 'Life is beautiful.', kind: 'word' as const, section: 'Test', order: 1 };
jest.mock('@/data/pcic', () => ({
  PCIC_LEVELS: ['A1', 'A2'],
  PCIC_VIEW_LEVELS: ['A1', 'A2'],
  pcicItemsForLevel: () => [mockFirst ?? CAT, NO_ART],
  findPcicItem: (id: string) => [mockFirst ?? CAT, NO_ART].find((i) => (i as { id: string }).id === id),
  levelOfItem: () => mockLevel,
  setPcicTarget: () => {},
}));

import { act, fireEvent, render } from '@testing-library/react-native';
import * as RN from 'react-native';
import { TextInput } from 'react-native';
import { SymbolView } from 'expo-symbols';

import { DEFAULT_SCENE, WORD_ART } from '@/data/wordArt';
import BeginnerCard from '@/components/learn/BeginnerCard';
import RecallCard from '@/components/learn/RecallCard';
import { artScale, fitWordSize, wordSize } from '@/components/learn/NightWordCard';
import Colors from '@/constants/Colors';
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

async function open(skin: SkinId, intro: boolean) {
  const db = getDb();
  await db.setOnboarding('en', 'es');
  await db.resetPcicCards();
  await db.resetGameProgress(RESUME_GAME_ID);
  await db.resetGameProgress(FLOW_GAME_ID);
  await db.setPcicLevel(mockLevel as 'A1' | 'A2');
  await db.setIntroCard(intro);
  await db.setGrammarPalette('brand');
  await db.setSkin(skin);
  const view = render(<ThemeProvider><PcicScreen /></ThemeProvider>);
  await flush();
  return view;
}

describe('Learn tab: the word picture', () => {
  let scheme: jest.SpyInstance;
  let focusSpy: jest.SpyInstance;
  beforeEach(() => {
    scheme = jest.spyOn(RN, 'useColorScheme').mockReturnValue('light');
    focusSpy = jest.spyOn(TextInput.prototype, 'focus').mockImplementation(() => {});
  });
  afterEach(() => {
    scheme.mockRestore();
    focusSpy.mockRestore();
  });

  it('night: the new-word card shows the picture of the word, then the default scene for a word without one', async () => {
    const view = await open('night', true);
    expect(view.getByTestId('intro-word')).toHaveTextContent('gato');
    const art = view.getByTestId('word-art');
    expect(art.findByType(RN.Image).props.source).toBe(WORD_ART.cat.source);
    await act(async () => { fireEvent.press(view.getByTestId('intro-learned')); });
    await flush();
    expect(view.getByTestId('intro-word')).toHaveTextContent('vida');
    expect(view.getByTestId('word-art').findByType(RN.Image).props.source).toBe(DEFAULT_SCENE);
  });

  it('night: the card keeps its word, meaning, example, both speakers and both buttons', async () => {
    const view = await open('night', true);
    expect(view.getByTestId('intro-translation')).toHaveTextContent('cat');
    expect(view.getByTestId('intro-example')).toHaveTextContent('El gato duerme.');
    expect(view.getByTestId('intro-example-translation')).toHaveTextContent('The cat sleeps.');
    expect(view.getByTestId('intro-speak-word')).toBeTruthy();
    expect(view.getByTestId('intro-speak-example')).toBeTruthy();
    expect(view.getByTestId('intro-learned')).toBeTruthy();
    expect(view.getByTestId('intro-not-yet')).toBeTruthy();
  });

  async function reveal(skin: SkinId) {
    const view = await open(skin, false);
    expect(view.queryByTestId('intro-word')).toBeNull();
    expect(view.queryByTestId('word-art')).toBeNull();
    fireEvent.changeText(view.UNSAFE_getByType(TextInput), 'xyz');
    // typing the answer is still before the answer
    expect(view.queryByTestId('word-art')).toBeNull();
    fireEvent.press(view.getByText('✓ Check'));
    await flush();
    // the answer is really revealed
    expect(view.getByTestId('pcic-result-box')).toBeTruthy();
    expect(view.getByTestId('pcic-correct-answer')).toBeTruthy();
    return view;
  }

  it.each(['A1', 'A2'])('night %s: no picture on the question before the answer, the own picture of the word on the revealed answer', async (level) => {
    mockLevel = level;
    try {
      const view = await reveal('night');
      expect(view.getByTestId('pcic-correct-answer')).toHaveTextContent(/gato/);
      expect(view.getByTestId('word-art').findByType(RN.Image).props.source).toBe(WORD_ART.cat.source);
      expect(view.getByTestId('pcic-correct-speak')).toBeTruthy();
      expect(view.getByTestId('pcic-example')).toHaveTextContent('El gato duerme.');
      expect(view.getByTestId('pcic-grade-again')).toBeTruthy();
      expect(view.getByTestId('pcic-grade-good')).toBeTruthy();
    } finally {
      mockLevel = 'A1';
    }
  });

  it('night: the revealed answer of a word without its own picture has none, not even the default scene', async () => {
    mockFirst = { ...NO_ART, order: 0 };
    try {
      const view = await reveal('night');
      expect(view.getByTestId('pcic-correct-answer')).toHaveTextContent(/vida/);
      expect(view.queryByTestId('word-art')).toBeNull();
    } finally {
      mockFirst = null;
    }
  });

  it('night: the revealed answer of a card with a photo has no word picture', async () => {
    mockFirst = { ...CAT, image: mockPhoto };
    try {
      expect((await reveal('night')).queryByTestId('word-art')).toBeNull();
    } finally {
      mockFirst = null;
    }
  });

  it.each<SkinId>(['brutal', 'classic', 'gamer', 'vonal', 'edes', 'radio'])('%s: the revealed answer shows the picture on A1 and not on A2', async (skin) => {
    const view = await reveal(skin);
    expect(view.getByTestId('word-art').findByType(RN.Image).props.source).toBe(WORD_ART.cat.source);
    view.unmount();
    mockLevel = 'A2';
    try {
      expect((await reveal(skin)).queryByTestId('word-art')).toBeNull();
    } finally {
      mockLevel = 'A1';
    }
  });

  it('night on a short screen: the revealed answer has no picture, the answer and the grade buttons stay', async () => {
    mockWindow = { width: 360, height: 520, scale: 2, fontScale: 1 };
    try {
      const view = await reveal('night');
      expect(view.queryByTestId('word-art')).toBeNull();
      expect(view.getByTestId('pcic-grade-good')).toBeTruthy();
    } finally {
      mockWindow = { width: 412, height: 915, scale: 2, fontScale: 1 };
    }
  });

  it.each<SkinId>(['brutal', 'classic', 'gamer'])('%s: the new-word card shows the picture of the word, and no box for a word without one', async (skin) => {
    const view = await open(skin, true);
    expect(view.getByTestId('intro-word')).toHaveTextContent('gato');
    expect(view.getByTestId('word-art').findByType(RN.Image).props.source).toBe(WORD_ART.cat.source);
    await act(async () => { fireEvent.press(view.getByTestId('intro-learned')); });
    await flush();
    expect(view.getByTestId('intro-word')).toHaveTextContent('vida');
    expect(view.queryByTestId('word-art')).toBeNull();
  });

  it('the next-day recall card shows the picture of the word; a card with a photo keeps only the photo', () => {
    const sides = { word: 'gato', translation: 'cat' };
    const props = { target: 'es', colors: Colors.light, onAnswer: () => {}, onDockHeight: () => {}, dockH: 0 } as const;
    const view = render(<ThemeProvider><RecallCard {...props} sides={sides} itemId={CAT.id} /></ThemeProvider>);
    expect(view.getByTestId('word-art').findByType(RN.Image).props.source).toBe(WORD_ART.cat.source);
    expect(view.queryByTestId('recall-word')).toBeNull();
    view.rerender(<ThemeProvider><RecallCard {...props} sides={{ ...sides, image: mockPhoto }} itemId={CAT.id} /></ThemeProvider>);
    expect(view.queryByTestId('word-art')).toBeNull();
    expect(view.getByTestId('learn-image')).toBeTruthy();
  });

  it('night on a short screen: the picture goes away, the word and the buttons stay', async () => {
    mockWindow = { width: 360, height: 520, scale: 2, fontScale: 1 };
    try {
      const view = await open('night', true);
      expect(view.queryByTestId('word-art')).toBeNull();
      expect(view.getByTestId('intro-word')).toHaveTextContent('gato');
      expect(view.getByTestId('intro-learned')).toBeTruthy();
      expect(view.getByTestId('intro-not-yet')).toBeTruthy();
    } finally {
      mockWindow = { width: 412, height: 915, scale: 2, fontScale: 1 };
    }
  });

  it('night on a wide window: picture box and word card together are at most 440 wide, centered', async () => {
    mockWindow = { width: 1920, height: 950, scale: 1, fontScale: 1 };
    try {
      const view = await open('night', true);
      const style = RN.StyleSheet.flatten(view.getByTestId('night-word').props.style);
      expect(style).toMatchObject({ width: '100%', maxWidth: 440, alignSelf: 'center' });
    } finally {
      mockWindow = { width: 412, height: 915, scale: 2, fontScale: 1 };
    }
  });

  it('night: a card with an existing photo keeps the photo and gets no picture box', async () => {
    mockFirst = { ...CAT, image: mockPhoto };
    try {
      const view = await open('night', true);
      expect(view.getByTestId('intro-word')).toHaveTextContent('gato');
      expect(view.queryByTestId('word-art')).toBeNull();
      expect(view.UNSAFE_getAllByType(RN.Image).map((i) => i.props.source)).toContain(mockPhoto.source);
    } finally {
      mockFirst = null;
    }
  });

  it('night: the two buttons stand side by side, under each other with a large system font', async () => {
    const view = await open('night', true);
    expect(RN.StyleSheet.flatten(view.getByTestId('learn-dock-pair').props.style).flexDirection).toBe('row');
    view.unmount();
    mockWindow = { width: 412, height: 915, scale: 2, fontScale: 1.6 };
    try {
      const big = await open('night', true);
      expect(RN.StyleSheet.flatten(big.getByTestId('learn-dock-pair').props.style).flexDirection).toBe('column');
    } finally {
      mockWindow = { width: 412, height: 915, scale: 2, fontScale: 1 };
    }
  });

  it('night: each button and each speaker does its own job', async () => {
    (await open('night', true)).unmount(); // sets the night skin
    const onLearned = jest.fn();
    const onNotYet = jest.fn();
    const sides = { word: 'gato', translation: 'cat', example: { text: 'El gato duerme.', translation: 'The cat sleeps.' } };
    const view = render(
      <ThemeProvider><BeginnerCard sides={sides} itemId="h6561" target="es" colors={Colors.light} onLearned={onLearned} onNotYet={onNotYet} onDockHeight={() => {}} dockH={0} /></ThemeProvider>,
    );
    await flush();
    expect(view.getByTestId('learn-dock-pair')).toBeTruthy();
    fireEvent.press(view.getByTestId('intro-not-yet'));
    expect([onNotYet.mock.calls.length, onLearned.mock.calls.length]).toEqual([1, 0]);
    fireEvent.press(view.getByTestId('intro-learned'));
    expect([onNotYet.mock.calls.length, onLearned.mock.calls.length]).toEqual([1, 1]);
    (speak as jest.Mock).mockClear();
    fireEvent.press(view.getByTestId('intro-speak-word'));
    fireEvent.press(view.getByTestId('intro-speak-example'));
    expect((speak as jest.Mock).mock.calls.map((c) => c[0])).toEqual(['gato', 'El gato duerme.']);
  });

  it('night: the speaker icon keeps its size with the largest system font, so its button never cuts it', async () => {
    const icon = (view: Awaited<ReturnType<typeof open>>) => view.getByTestId('intro-speak-word').findByType(SymbolView).props;
    const view = await open('night', true);
    const normal = icon(view).size;
    view.unmount();
    mockWindow = { width: 412, height: 915, scale: 2, fontScale: 2 };
    try {
      const big = icon(await open('night', true));
      // the icon is a font glyph: Android multiplies its size by the system font scale
      expect(big.size * 2).toBeCloseTo(normal);
      expect(RN.StyleSheet.flatten(big.style)).toMatchObject({ width: normal, height: normal });
    } finally {
      mockWindow = { width: 412, height: 915, scale: 2, fontScale: 1 };
    }
  });

  it('wordSize: a card with several long variants gets a smaller font, so its example stays above the buttons', () => {
    expect(wordSize('jó éjszakát / jó éjszakát kívánok / jó éjt')).toBe(30);
    expect(wordSize('jó reggelt')).toBe(44);
  });

  it('fitWordSize: a long word never needs a mid-word break with a large system font', () => {
    expect(fitWordSize('az anya', 412, 1)).toBe(44);
    expect(fitWordSize('viszontlátásra', 412, 1)).toBe(30);
    expect(fitWordSize('viszontlátásra', 412, 1.6) * 1.6 * 0.6 * 14).toBeLessThanOrEqual(412 - 40 - 106);
  });

  it('wordSize: a long word gets a smaller font, a short one the big one', () => {
    expect(wordSize('az anya')).toBe(44);
    expect(wordSize('viszontlátásra')).toBe(30);
    expect(wordSize('megszentségteleníthetetlenségeitekért')).toBe(25);
  });

  it('artScale: full on a tall screen, smaller on a shorter one, gone on a short screen or with a large system font', () => {
    expect(artScale(915, 1)).toBe(1);
    expect(artScale(760, 1)).toBe(0.75);
    expect(artScale(700, 1)).toBe(0.55);
    expect(artScale(640, 1)).toBe(0);
    expect(artScale(915, 1.3)).toBe(0.75);
    expect(artScale(915, 1.6)).toBe(0.55);
    expect(artScale(760, 1.6)).toBe(0);
  });
});
