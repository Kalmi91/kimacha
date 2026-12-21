// Look E, first slice: the night skin's new-word card shows the word's picture (or the default rooftop scene) above the card;
// a question before the answer never shows it, no other skin shows it, and a short screen takes the picture away first.
jest.mock('@/lib/database', () => jest.requireActual('@/lib/database.web'));
jest.mock('@/lib/speech', () => require('@/test-utils/mocks').speechMock());
jest.mock('expo-router', () => require('@/test-utils/mocks').focusEffectRouterMock());
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, left: 0, right: 0, bottom: 0 }),
}));

let mockWindow = { width: 412, height: 915, scale: 2, fontScale: 1 };
jest.mock('react-native/Libraries/Utilities/useWindowDimensions', () => ({ __esModule: true, default: () => mockWindow }));

const CAT = { id: 'h6561', es: 'gato', en: 'cat', exampleEs: 'El gato duerme.', exampleEn: 'The cat sleeps.', kind: 'word' as const, section: 'Test', order: 0 };
const NO_ART = { id: 'zz-no-art', es: 'vida', en: 'life', exampleEs: 'La vida es bonita.', exampleEn: 'Life is beautiful.', kind: 'word' as const, section: 'Test', order: 1 };
jest.mock('@/data/pcic', () => ({
  PCIC_LEVELS: ['A1'],
  PCIC_VIEW_LEVELS: ['A1'],
  pcicItemsForLevel: () => [CAT, NO_ART],
  findPcicItem: (id: string) => [CAT, NO_ART].find((i) => i.id === id),
  levelOfItem: () => 'A1',
  setPcicTarget: () => {},
}));

import { act, fireEvent, render } from '@testing-library/react-native';
import * as RN from 'react-native';
import { TextInput } from 'react-native';

import { DEFAULT_SCENE, WORD_ART } from '@/data/wordArt';
import { artScale, wordSize } from '@/components/learn/NightWordCard';
import type { SkinId } from '@/constants/Skins';
import { getDb } from '@/lib/database';
import { FLOW_GAME_ID } from '@/lib/learn/a1Flow';
import { RESUME_GAME_ID } from '@/lib/resumeRoute';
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
  await db.setPcicLevel('A1');
  await db.setIntroCard(intro);
  await db.setGrammarPalette('brand');
  await db.setSkin(skin);
  const view = render(<ThemeProvider><PcicScreen /></ThemeProvider>);
  await flush();
  return view;
}

describe('Learn tab: the night skin word picture', () => {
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

  it('night: a question before the answer (the typing card) has no picture, and neither has the revealed answer', async () => {
    const view = await open('night', false);
    expect(view.queryByTestId('intro-word')).toBeNull();
    expect(view.queryByTestId('word-art')).toBeNull();
    fireEvent.changeText(view.UNSAFE_getByType(TextInput), 'xyz');
    fireEvent.press(view.getByText('✓ Check'));
    await flush();
    expect(view.queryByTestId('word-art')).toBeNull();
  });

  it.each<SkinId>(['brutal', 'classic', 'gamer'])('%s: the new-word card has no picture box', async (skin) => {
    const view = await open(skin, true);
    expect(view.getByTestId('intro-word')).toHaveTextContent('gato');
    expect(view.queryByTestId('word-art')).toBeNull();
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
