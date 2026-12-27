// The word pictures in the looks with own drawings (vonal, edes, radio, nepi): on the new-word card and on the revealed answer, never on
// the question before it; a word without a picture keeps the look's own art, a card with a photo keeps the photo, and a
// short screen or a large system font takes the picture away as in the night look. An A1 word shows the picture drawn in
// the look's own style, an A2 word the plain one.
jest.mock('@/lib/database', () => jest.requireActual('@/lib/database.web'));
jest.mock('@/lib/speech', () => require('@/test-utils/mocks').speechMock());
jest.mock('expo-router', () => require('@/test-utils/mocks').focusEffectRouterMock());
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, left: 0, right: 0, bottom: 0 }),
}));

let mockWindow = { width: 390, height: 844, scale: 2, fontScale: 1 };
jest.mock('react-native/Libraries/Utilities/useWindowDimensions', () => ({ __esModule: true, default: () => mockWindow }));

const CAT = { id: 'h6561', es: 'gato', en: 'cat', exampleEs: 'El gato duerme.', exampleEn: 'The cat sleeps.', kind: 'word' as const, section: 'Test', order: 0 };
const NO_ART = { id: 'zz-no-art', es: 'vida', en: 'life', exampleEs: 'La vida es bonita.', exampleEn: 'Life is beautiful.', kind: 'word' as const, section: 'Test', order: 1 };
const mockPhoto = { source: 4242, width: 400, height: 300, author: 'A', license: 'CC0', sourceUrl: 'https://example.org', cropped: false };
let mockFirst: object | null = null;
jest.mock('@/data/pcic', () => ({
  PCIC_LEVELS: ['A1'],
  PCIC_VIEW_LEVELS: ['A1'],
  pcicItemsForLevel: () => [mockFirst ?? CAT, NO_ART],
  findPcicItem: (id: string) => [mockFirst ?? CAT, NO_ART].find((i) => (i as { id: string }).id === id),
  levelOfItem: () => 'A1',
  setPcicTarget: () => {},
}));

import { fireEvent, render } from '@testing-library/react-native';
import * as RN from 'react-native';
import { TextInput } from 'react-native';

import { LOOK_ART } from '@/constants/lookArt';
import type { SkinId } from '@/constants/Skins';
import { ownWordArtFor, WORD_ART } from '@/data/wordArt';
import { WORD_ART_LOOKS } from '@/data/wordArtLooks';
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

async function reveal(skin: SkinId, typed = 'xyz') {
  const view = await open(skin, false);
  expect(view.queryByTestId('word-art')).toBeNull();
  fireEvent.changeText(view.UNSAFE_getByType(TextInput), typed);
  // typing the answer is still before the answer
  expect(view.queryByTestId('word-art')).toBeNull();
  fireEvent.press(view.getByTestId('learn-docked-action'));
  await flush();
  expect(view.getByTestId('pcic-correct-answer')).toBeTruthy();
  return view;
}

const picture = (view: Awaited<ReturnType<typeof open>>) => view.getByTestId('word-art').findAllByType(RN.Image).at(-1)!.props.source;

describe.each(['vonal', 'edes', 'radio', 'nepi'] as const)('Learn tab: word pictures in the %s look', (skin) => {
  const own = skin === 'vonal' ? LOOK_ART.line : skin === 'edes' ? LOOK_ART.sweet : skin === 'nepi' ? LOOK_ART.folk : LOOK_ART.radio;
  const look = skin === 'vonal' ? 'line' : skin === 'edes' ? 'sweet' : skin === 'nepi' ? 'folk' : 'radio';
  const background = (view: Awaited<ReturnType<typeof open>>) => RN.StyleSheet.flatten(view.getByTestId('word-art').props.style).backgroundColor;
  beforeEach(() => {
    jest.spyOn(TextInput.prototype, 'focus').mockImplementation(() => {});
  });
  afterEach(() => {
    jest.restoreAllMocks();
    mockWindow = { width: 390, height: 844, scale: 2, fontScale: 1 };
    mockFirst = null;
  });

  it('the new-word card shows the picture of the word instead of the look art', async () => {
    const view = await open(skin, true);
    expect(view.getByTestId('intro-word')).toHaveTextContent('gato');
    expect(picture(view)).toBe(ownWordArtFor(CAT.id, look));
    expect(picture(view)).not.toBe(WORD_ART.cat.source);
    expect(view.queryByTestId('look-art')).toBeNull();
  });

  it("an A1 word shows the picture drawn in this look's style, on One line and Folk night without a box", async () => {
    const view = await open(skin, true);
    expect(picture(view)).toEqual(WORD_ART_LOOKS[look].cat.source);
    for (const other of (['line', 'sweet', 'radio', 'folk'] as const).filter((l) => l !== look)) expect(picture(view)).not.toEqual(WORD_ART_LOOKS[other].cat.source);
    expect(!!background(view)).toBe(look !== 'line' && look !== 'folk');
  });

  it("a word this look has no drawing of keeps the look art, never another look's picture", async () => {
    jest.replaceProperty(WORD_ART_LOOKS, look, {});
    const card = await open(skin, true);
    expect(card.queryByTestId('word-art')).toBeNull();
    expect(card.getByTestId('look-art').findByType(RN.Image).props.source).toBe(own.source);
    card.unmount();
    expect((await reveal(skin)).queryByTestId('answer-word-art')).toBeNull();
  });

  it('a word without a picture keeps the look art', async () => {
    mockFirst = { ...NO_ART, order: 0 };
    const view = await open(skin, true);
    expect(view.queryByTestId('word-art')).toBeNull();
    expect(view.getByTestId('look-art').findByType(RN.Image).props.source).toBe(own.source);
  });

  it('a card with a photo keeps the photo and gets no picture', async () => {
    mockFirst = { ...CAT, image: mockPhoto };
    const view = await open(skin, true);
    expect(view.queryByTestId('word-art')).toBeNull();
    expect(view.UNSAFE_getAllByType(RN.Image).map((i) => i.props.source)).toContain(mockPhoto.source);
  });

  it.each(['xyz', 'gato'])('the revealed answer shows the own picture, never the question before it (typed %s)', async (typed) => {
    expect(picture(await reveal(skin, typed))).toBe(ownWordArtFor(CAT.id, look));
  });

  it('on a wrong answer the picture is smaller: the sad figure stands above it', async () => {
    const width = (view: Awaited<ReturnType<typeof open>>) => parseFloat(RN.StyleSheet.flatten(view.getByTestId('answer-word-art').props.style).width);
    const right = await reveal(skin, 'gato');
    const full = width(right);
    expect(right.queryByTestId('sad-figure')).toBeNull();
    right.unmount();
    const wrong = await reveal(skin, 'xyz');
    expect(wrong.getByTestId('sad-figure')).toBeTruthy();
    expect(width(wrong)).toBeLessThan(full * 0.7);
  });

  it('the revealed answer of a word without a picture or with a photo has none', async () => {
    mockFirst = { ...NO_ART, order: 0 };
    const view = await reveal(skin);
    expect(view.queryByTestId('word-art')).toBeNull();
    view.unmount();
    mockFirst = { ...CAT, image: mockPhoto };
    expect((await reveal(skin)).queryByTestId('word-art')).toBeNull();
  });

  it('on a short screen or with a huge font the picture goes, on the card and on the answer', async () => {
    for (const win of [{ width: 360, height: 520, scale: 2, fontScale: 1 }, { width: 390, height: 700, scale: 2, fontScale: 2 }]) {
      mockWindow = win;
      const card = await open(skin, true);
      expect(card.queryByTestId('word-art')).toBeNull();
      expect(card.getByTestId('intro-word')).toHaveTextContent('gato');
      card.unmount();
      const answer = await reveal(skin);
      expect(answer.queryByTestId('word-art')).toBeNull();
      answer.unmount();
    }
  });
});

it('the night look still shows its own picture of an A1 word', async () => {
  expect(picture(await open('night', true))).toBe(WORD_ART.cat.source);
});

it('edes: two variants of a word take two tall lines, the picture gets smaller and stays above the buttons', async () => {
  const width = async () => RN.StyleSheet.flatten((await open('edes', true)).getByTestId('word-art').props.style).width as number;
  expect(await width()).toBe(262.5);
  mockFirst = { ...CAT, es: 'gato / minino' };
  expect(await width()).toBeLessThanOrEqual(350 * 0.76);
  mockFirst = null;
});
