// The A1 beginner flow on the Learn screen, played through (the first half; the next-day recall and the same-day typing
// extend it): an English speaker learning Hungarian marks three new words "learned", the matching window opens, a flawless
// round moves the words to stage "recall" due tomorrow, a wrong pair keeps its words in "match" and in the next window.

jest.mock('@/lib/database', () => jest.requireActual('@/lib/database.web'));
jest.mock('@/lib/speech', () => require('@/test-utils/mocks').speechMock());
jest.mock('expo-router', () => ({
  useFocusEffect: (cb: () => void) => {
    const { useEffect } = require('react');
    useEffect(cb, []);
  },
  router: { push: jest.fn() },
}));
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, left: 0, right: 0, bottom: 0 }),
}));

const WORDS = [
  ['apple', 'alma', 'manzana'], ['house', 'ház', 'casa'], ['water', 'víz', 'agua'], ['bread', 'kenyér', 'pan'],
  ['milk', 'tej', 'leche'], ['dog', 'kutya', 'perro'], ['cat', 'macska', 'gato'], ['book', 'könyv', 'libro'],
];
const mockItems = WORDS.map(([en, hu, es], i) => ({
  id: `a1-w${i}`, en, hu, es, exampleEn: `The ${en}.`, exampleHu: `A ${hu}.`, exampleEs: `El ${es}.`, kind: 'word' as const, section: 'Test', order: i,
}));
jest.mock('@/data/pcic', () => ({
  PCIC_LEVELS: ['A1'],
  PCIC_VIEW_LEVELS: ['A1'],
  pcicItemsForLevel: () => mockItems,
  findPcicItem: (id: string) => mockItems.find((i) => i.id === id),
  levelOfItem: () => 'A1',
  setPcicTarget: () => {},
}));

import { act, fireEvent, render } from '@testing-library/react-native';
import { TextInput } from 'react-native';

import { getDb } from '@/lib/database';
import { RESUME_GAME_ID } from '@/lib/resumeRoute';
import { FLOW_GAME_ID } from '@/lib/learn/a1Flow';
import { addDays } from '@/lib/sm2';
import { localDateString } from '@/lib/usageStats';
import PcicScreen from '../index';

const flush = async (times = 6) => {
  for (let i = 0; i < times; i++) await act(async () => { await Promise.resolve(); });
};
const stages = async () => Object.fromEntries((await getDb().getGameProgress(FLOW_GAME_ID)).map((r) => [r.itemId, [r.state, (r.data as { due?: string } | undefined)?.due]]));
type View = ReturnType<typeof render>;
const learn = async (view: View) => { await act(async () => { fireEvent.press(view.getByTestId('intro-learned')); }); await flush(); };
const pair = (view: View, id: string, rightId = id) => {
  fireEvent.press(view.getByTestId(`match-tile-l-${id}`));
  fireEvent.press(view.getByTestId(`match-tile-r-${rightId}`));
};
const cont = async (view: View) => { await act(async () => { fireEvent.press(view.getByTestId('match-continue')); }); await flush(); };

describe('Learn tab: the A1 beginner flow, learned -> matching -> recall', () => {
  let focusSpy: jest.SpyInstance;
  beforeEach(async () => {
    const db = getDb();
    await db.setOnboarding('en', 'hu');
    await db.resetPcicCards();
    await db.resetGameProgress(RESUME_GAME_ID);
    await db.resetGameProgress(FLOW_GAME_ID);
    await db.setPcicLevel('A1');
    await db.setDailyNewLimit(10);
    await db.setIntroCard(true);
    focusSpy = jest.spyOn(TextInput.prototype, 'focus').mockImplementation(() => {});
  });
  afterEach(() => focusSpy.mockRestore());

  it('three learned words open the window: 3 pairs and tiles without a partner, English | Hungarian', async () => {
    const view = render(<PcicScreen />);
    await flush();
    expect(view.getByTestId('intro-translation')).toHaveTextContent('apple');
    expect(view.getByTestId('intro-word')).toHaveTextContent('alma');
    await learn(view);
    await learn(view);
    expect(view.queryByTestId('learn-match-window')).toBeNull();
    await learn(view);
    expect(view.getByTestId('learn-match-window')).toBeTruthy();
    for (const id of ['a1-w0', 'a1-w1', 'a1-w2']) {
      expect(view.getByTestId(`match-tile-l-${id}`)).toBeTruthy();
      expect(view.getByTestId(`match-tile-r-${id}`)).toBeTruthy();
    }
    expect(view.getByTestId('match-tile-l-a1-w0')).toHaveTextContent('apple');
    expect(view.getByTestId('match-tile-r-a1-w0')).toHaveTextContent('alma');
    const tiles = view.queryAllByTestId(/^match-tile-/);
    expect(tiles.length).toBeGreaterThanOrEqual(7);
    expect(tiles.length).toBeLessThanOrEqual(8);
    expect(view.queryByTestId('match-continue')).toBeNull();
    expect(view.queryByTestId('intro-word')).toBeNull();
    expect(await stages()).toEqual({ 'a1-w0': ['match', undefined], 'a1-w1': ['match', undefined], 'a1-w2': ['match', undefined] });
  });

  it('every pair right: the words go to "recall", due tomorrow, and the next new card follows', async () => {
    const view = render(<PcicScreen />);
    await flush();
    for (let i = 0; i < 3; i++) await learn(view);
    pair(view, 'a1-w0'); pair(view, 'a1-w1');
    expect(view.queryByTestId('match-continue')).toBeNull();
    pair(view, 'a1-w2');
    expect(view.queryByTestId('match-wrong')).toBeNull();
    await cont(view);
    const tomorrow = addDays(localDateString(), 1);
    expect(await stages()).toEqual({ 'a1-w0': ['recall', tomorrow], 'a1-w1': ['recall', tomorrow], 'a1-w2': ['recall', tomorrow] });
    expect(view.queryByTestId('learn-match-window')).toBeNull();
    expect(view.getByTestId('intro-word')).toHaveTextContent('kenyér');
    // the three words are still introduced today and never come back as new cards
    expect((await getDb().getPcicCards()).filter((c) => c.introducedAt === localDateString()).map((c) => c.itemId).sort()).toEqual(['a1-w0', 'a1-w1', 'a1-w2']);
  });

  it('one wrong pair: those cards stay in "match" and are in the next window; a tile without a partner is a wrong attempt too (it marks the real card it was tried with)', async () => {
    const view = render(<PcicScreen />);
    await flush();
    for (let i = 0; i < 3; i++) await learn(view);
    pair(view, 'a1-w0', 'a1-w1'); // wrong: apple with ház
    expect(view.getByTestId('match-wrong')).toBeTruthy();
    const lone = view.queryAllByTestId(/^match-tile-/).find((t) => !/-a1-w[012]$/.test(String(t.props.testID)))!;
    expect(lone).toBeTruthy();
    fireEvent.press(lone);
    fireEvent.press(view.getByTestId(String(lone.props.testID).startsWith('match-tile-l-') ? 'match-tile-r-a1-w0' : 'match-tile-l-a1-w0'));
    expect(view.getByTestId('match-wrong')).toBeTruthy();
    pair(view, 'a1-w0'); pair(view, 'a1-w1'); pair(view, 'a1-w2');
    await cont(view);
    const tomorrow = addDays(localDateString(), 1);
    expect(await stages()).toEqual({ 'a1-w0': ['match', undefined], 'a1-w1': ['match', undefined], 'a1-w2': ['recall', tomorrow] });
    // the next new word, learned: it makes 3 waiting cards again, the two missed ones come first
    expect(view.getByTestId('intro-word')).toHaveTextContent('kenyér');
    await learn(view);
    expect(view.getByTestId('learn-match-window')).toBeTruthy();
    for (const id of ['a1-w0', 'a1-w1', 'a1-w3']) expect(view.getByTestId(`match-tile-l-${id}`)).toBeTruthy();
    expect(view.queryByTestId('match-tile-l-a1-w2')).toBeNull();
  });

  it('1-2 learned words wait for a window; it opens when nothing else is left today', async () => {
    const db = getDb();
    await db.setDailyNewLimit(2);
    const view = render(<PcicScreen />);
    await flush();
    await learn(view);
    expect(view.queryByTestId('learn-match-window')).toBeNull();
    await learn(view);
    expect(view.getByTestId('learn-match-window')).toBeTruthy();
    expect(view.getByTestId('match-tile-l-a1-w0')).toBeTruthy();
    expect(view.getByTestId('match-tile-l-a1-w1')).toBeTruthy();
  });

  it('leaving and returning keeps the stages: the window is there again from its "match" rows', async () => {
    const first = render(<PcicScreen />);
    await flush();
    for (let i = 0; i < 3; i++) await learn(first);
    expect(first.getByTestId('learn-match-window')).toBeTruthy();
    first.unmount();
    const second = render(<PcicScreen />);
    await flush();
    expect(second.getByTestId('learn-match-window')).toBeTruthy();
    expect(second.getByTestId('match-tile-l-a1-w2')).toBeTruthy();
  });

  it('with the switch off the stage rows are ignored: plain typing cards, the words are cards again', async () => {
    const view = render(<PcicScreen />);
    await flush();
    for (let i = 0; i < 3; i++) await learn(view);
    view.unmount();
    await getDb().setIntroCard(false);
    const off = render(<PcicScreen />);
    await flush();
    expect(off.queryByTestId('learn-match-window')).toBeNull();
    expect(off.queryByTestId('intro-word')).toBeNull();
    expect(off.UNSAFE_queryByType(TextInput)).not.toBeNull();
  });
});
