// A beginner's first day on the Learn tab: the end screen counts the words that were just learned (tiles and "introduced"),
// a matched pair is an answer, a wrong pair is an "Again", and the next day's typing of a learned word is not "New" again.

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
  findPcicItem: (id: string) => mockItems.find((i) => i.id === id) ?? (id === 'b1-old' ? { ...mockItems[0], id } : undefined),
  levelOfItem: (id: string) => (id.startsWith('a1') ? 'A1' : 'B1'),
  setPcicTarget: () => {},
}));

import { act, fireEvent, render } from '@testing-library/react-native';
import { TextInput } from 'react-native';

import { getDb } from '@/lib/database';
import { getXp } from '@/lib/dailyXp';
import { t } from '@/lib/i18n';
import { RESUME_GAME_ID } from '@/lib/resumeRoute';
import { FLOW_GAME_ID } from '@/lib/learn/a1Flow';
import { sm2NewCard } from '@/lib/sm2';
import PcicScreen from '../index';

const flush = async (times = 6) => {
  for (let i = 0; i < times; i++) await act(async () => { await Promise.resolve(); });
};
type View = ReturnType<typeof render>;
const learn = async (view: View) => { await act(async () => { fireEvent.press(view.getByTestId('intro-learned')); }); await flush(); };
const pair = (view: View, id: string, rightId = id) => {
  fireEvent.press(view.getByTestId(`match-tile-l-${id}`));
  fireEvent.press(view.getByTestId(`match-tile-r-${rightId}`));
};
const cont = async (view: View) => { await act(async () => { fireEvent.press(view.getByTestId('match-continue')); }); await flush(); };

// The done screen's tile: the number stands right before its label in the rendered text.
const texts = (node: unknown): string[] => {
  if (node == null) return [];
  if (typeof node === 'string') return [node];
  if (Array.isArray(node)) return node.flatMap(texts);
  return texts((node as { children?: unknown }).children);
};
const tiles = (view: View) => {
  const all = texts(view.toJSON());
  return Object.fromEntries(['Answered', 'New', 'Again'].map((label) => [label, all[all.indexOf(label) - 1]]));
};

describe('Learn tab: the first day of an A1 beginner, the end screen', () => {
  let focusSpy: jest.SpyInstance;
  beforeEach(async () => {
    const db = getDb();
    await db.setOnboarding('en', 'hu');
    await db.resetPcicCards();
    await db.resetGameProgress(RESUME_GAME_ID);
    await db.resetGameProgress(FLOW_GAME_ID);
    // a word of another level from an earlier day: the very first day has a done screen without tiles (LearnDone.test.tsx)
    await db.upsertPcicCard({ ...sm2NewCard('b1-old'), state: 'review', introducedAt: '2026-01-01', lastReview: '2026-01-01', due: '2999-01-01' });
    await db.setPcicLevel('A1');
    await db.setDailyNewLimit(3);
    await db.setIntroCard(true);
    focusSpy = jest.spyOn(TextInput.prototype, 'focus').mockImplementation(() => {});
  });
  afterEach(() => { focusSpy.mockRestore(); jest.useRealTimers(); });

  it('three learned words and a flawless window: 3 Answered, 3 New, 0 Again, 3 introduced', async () => {
    const view = render(<PcicScreen />);
    await flush();
    for (let i = 0; i < 3; i++) await learn(view);
    for (const id of ['a1-w0', 'a1-w1', 'a1-w2']) pair(view, id);
    await cont(view);
    expect(tiles(view)).toEqual({ Answered: '3', New: '3', Again: '0' });
    expect(view.getByText('3 / 8 words introduced')).toBeTruthy();
  });

  it('a wrong pair counts as Again, and the repeated window adds to Answered', async () => {
    const view = render(<PcicScreen />);
    await flush();
    for (let i = 0; i < 3; i++) await learn(view);
    pair(view, 'a1-w0', 'a1-w1'); // wrong: both words are marked
    pair(view, 'a1-w0'); pair(view, 'a1-w1'); pair(view, 'a1-w2');
    await cont(view);
    // the two missed words are the only thing left: their window is open again
    pair(view, 'a1-w0'); pair(view, 'a1-w1');
    await cont(view);
    expect(tiles(view)).toEqual({ Answered: '5', New: '3', Again: '2' });
  });

  it('"learned" then undo takes the New back', async () => {
    const view = render(<PcicScreen />);
    await flush();
    await learn(view);
    await act(async () => { fireEvent.press(view.getByLabelText(t().pcic.undo)); });
    await flush();
    for (let i = 0; i < 3; i++) await learn(view);
    for (const id of ['a1-w0', 'a1-w1', 'a1-w2']) pair(view, id);
    await cont(view);
    expect(tiles(view)).toEqual({ Answered: '3', New: '3', Again: '0' });
  });

  it('the next day, the right typed answer of a learned word: 1 Answered, 0 New', async () => {
    await getDb().setDailyNewLimit(1);
    const day1 = render(<PcicScreen />);
    await flush();
    await learn(day1);
    pair(day1, 'a1-w0');
    await cont(day1);
    day1.unmount();
    const d = new Date();
    d.setDate(d.getDate() + 1);
    d.setHours(12, 0, 0, 0);
    jest.useFakeTimers({ now: d, doNotFake: ['nextTick', 'setImmediate', 'queueMicrotask', 'setTimeout', 'clearTimeout', 'setInterval', 'clearInterval', 'requestAnimationFrame', 'cancelAnimationFrame', 'performance'] });
    await getDb().setDailyNewLimit(0);
    const view = render(<PcicScreen />);
    await flush();
    await act(async () => { fireEvent.press(view.getByTestId('recall-reveal')); });
    await act(async () => { fireEvent.press(view.getByTestId('recall-knew')); });
    await flush();
    fireEvent.changeText(view.UNSAFE_getByType(TextInput), 'alma');
    await act(async () => { fireEvent.press(view.getByText('✓ Check')); });
    await flush();
    await act(async () => { fireEvent.press(view.getByText('Knew it')); });
    await flush();
    expect(tiles(view)).toEqual({ Answered: '1', New: '0', Again: '0' });
  });

  it('every flawless pair earns 1 XP, and the chip shows it', async () => {
    const before = (await getXp()).xp;
    const view = render(<PcicScreen />);
    await flush();
    for (let i = 0; i < 3; i++) await learn(view);
    expect((await getXp()).xp).toBe(before);
    for (const id of ['a1-w0', 'a1-w1', 'a1-w2']) pair(view, id);
    await cont(view);
    expect((await getXp()).xp).toBe(before + 3);
    expect(texts(view.toJSON()).join('|')).toContain(t().pcic.badgeXp(before + 3, 50));
  });

  it('a pair with a wrong attempt earns nothing until a later window has it flawless', async () => {
    const before = (await getXp()).xp;
    const view = render(<PcicScreen />);
    await flush();
    for (let i = 0; i < 3; i++) await learn(view);
    pair(view, 'a1-w0', 'a1-w1'); // wrong: both words are marked
    pair(view, 'a1-w0'); pair(view, 'a1-w1'); pair(view, 'a1-w2');
    await cont(view);
    expect((await getXp()).xp).toBe(before + 1);
    pair(view, 'a1-w0'); pair(view, 'a1-w1');
    await cont(view);
    expect((await getXp()).xp).toBe(before + 3);
  });

  it('a double tap on Continue counts the window once', async () => {
    const before = (await getXp()).xp;
    const view = render(<PcicScreen />);
    await flush();
    for (let i = 0; i < 3; i++) await learn(view);
    for (const id of ['a1-w0', 'a1-w1', 'a1-w2']) pair(view, id);
    await act(async () => {
      const button = view.getByTestId('match-continue');
      fireEvent.press(button);
      fireEvent.press(button);
    });
    await flush();
    expect((await getXp()).xp).toBe(before + 3);
    expect(tiles(view)).toEqual({ Answered: '3', New: '3', Again: '0' });
  });
});
