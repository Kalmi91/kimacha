// The A1 intro card on the Learn screen: the word is spoken in the target language (never the source prompt), the keyboard
// stays closed, three taps walk the sides, only side 3 has the two buttons, and returning to the tab starts the card again
// at side 1 with the word spoken once (the typing card's own rule, pcicRefocus.test.tsx, is not touched).

jest.mock('@/lib/database', () => jest.requireActual('@/lib/database.web'));
jest.mock('@/lib/speech', () => require('@/test-utils/mocks').speechMock());

let mockFocus: (() => void) | null = null;
jest.mock('expo-router', () => ({
  useFocusEffect: (cb: () => void) => {
    const { useEffect } = require('react');
    mockFocus = cb;
    useEffect(cb, []);
  },
  router: { push: jest.fn() },
}));

jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, left: 0, right: 0, bottom: 0 }),
}));

const FIXTURE_ITEM = { id: 'a1-x1', es: 'vida', en: 'life', exampleEs: 'La vida es bonita.', exampleEn: 'Life is beautiful.', kind: 'word' as const, section: 'Test', order: 0 };
const SECOND_ITEM = { id: 'a1-x2', es: 'casa', en: 'house', kind: 'word' as const, section: 'Test', order: 1 };
jest.mock('@/data/pcic', () => ({
  PCIC_LEVELS: ['A1'],
  PCIC_VIEW_LEVELS: ['A1'],
  pcicItemsForLevel: () => [FIXTURE_ITEM, SECOND_ITEM],
  findPcicItem: (id: string) => [FIXTURE_ITEM, SECOND_ITEM].find((i) => i.id === id),
  levelOfItem: () => 'A1',
  setPcicTarget: () => {},
}));

import { act, fireEvent, render, waitFor } from '@testing-library/react-native';
import { ActivityIndicator, TextInput } from 'react-native';

import { getDb } from '@/lib/database';
import { speak, speakAuto } from '@/lib/speech';
import { RESUME_GAME_ID } from '@/lib/resumeRoute';
import PcicScreen from '../index';

const mockSpeak = speak as jest.Mock;
const mockSpeakAuto = speakAuto as jest.Mock;

const flush = async (times = 6) => {
  for (let i = 0; i < times; i++) {
    await act(async () => {
      await Promise.resolve();
    });
  }
};

describe('Learn tab: the A1 intro card', () => {
  let focusSpy: jest.SpyInstance;

  beforeEach(async () => {
    const db = getDb();
    await db.setOnboarding('en', 'es');
    await db.resetPcicCards();
    await db.resetGameProgress(RESUME_GAME_ID);
    await db.setPcicLevel('A1');
    await db.setIntroCard(true);
    mockSpeak.mockClear();
    mockSpeakAuto.mockClear();
    focusSpy = jest.spyOn(TextInput.prototype, 'focus').mockImplementation(() => {});
  });

  afterEach(() => {
    focusSpy.mockRestore();
  });

  it('speaks the target word once, never the source prompt, and opens no keyboard', async () => {
    const view = render(<PcicScreen />);
    await flush();
    expect(view.getByTestId('intro-word')).toHaveTextContent('vida');
    expect(mockSpeak).toHaveBeenCalledTimes(1);
    expect(mockSpeak.mock.calls[0][0]).toBe('vida');
    expect(mockSpeak.mock.calls.some((c) => c[0] === 'life')).toBe(false);
    expect(view.UNSAFE_queryByType(TextInput)).toBeNull();
    await new Promise((resolve) => setTimeout(resolve, 700));
    expect(focusSpy).not.toHaveBeenCalled();
  });

  it('three taps walk the sides; the two buttons are only on side 3, and the example has its own speaker', async () => {
    const view = render(<PcicScreen />);
    await flush();
    expect(view.queryByTestId('intro-translation')).toBeNull();
    expect(view.queryByTestId('intro-learned')).toBeNull();
    expect(view.queryByTestId('intro-not-yet')).toBeNull();
    fireEvent.press(view.getByTestId('intro-word'));
    expect(view.getByTestId('intro-word')).toHaveTextContent('vida');
    expect(view.getByTestId('intro-translation')).toHaveTextContent('life');
    expect(view.queryByTestId('intro-example')).toBeNull();
    expect(view.queryByTestId('intro-learned')).toBeNull();
    fireEvent.press(view.getByTestId('intro-next'));
    expect(view.getByTestId('intro-word')).toHaveTextContent('vida');
    expect(view.getByTestId('intro-translation')).toHaveTextContent('life');
    expect(view.getByTestId('intro-example')).toHaveTextContent('La vida es bonita.');
    expect(view.getByTestId('intro-example-translation')).toHaveTextContent('Life is beautiful.');
    expect(view.getByTestId('intro-learned')).toBeTruthy();
    expect(view.getByTestId('intro-not-yet')).toBeTruthy();
    mockSpeak.mockClear();
    fireEvent.press(view.getByTestId('intro-speak-example'));
    expect(mockSpeak).toHaveBeenCalledWith('La vida es bonita.', 'es-MX', { gender: 'f' });
  });

  it('"I learned it" saves the word and shows the next card from side 1', async () => {
    const view = render(<PcicScreen />);
    await flush();
    fireEvent.press(view.getByTestId('intro-word'));
    fireEvent.press(view.getByTestId('intro-next'));
    await act(async () => { fireEvent.press(view.getByTestId('intro-learned')); });
    await flush();
    expect(await getDb().getPcicCard('a1-x1')).toMatchObject({ state: 'review', interval: 2 });
    expect(view.getByTestId('intro-word')).toHaveTextContent('casa');
    expect(view.queryByTestId('intro-translation')).toBeNull();
  });

  it('a card with no example shows side 3 without a sentence, and the buttons are still there', async () => {
    await getDb().upsertPcicCard({ itemId: 'a1-x1', state: 'review', step: 0, ease: 2.5, interval: 5, reps: 3, lapses: 0, due: '2999-01-01', lastReview: '2026-01-01', introducedAt: '2026-01-01' });
    const view = render(<PcicScreen />);
    await flush();
    expect(view.getByTestId('intro-word')).toHaveTextContent('casa');
    fireEvent.press(view.getByTestId('intro-word'));
    fireEvent.press(view.getByTestId('intro-next'));
    expect(view.queryByTestId('intro-example')).toBeNull();
    expect(view.queryByTestId('intro-speak-example')).toBeNull();
    expect(view.getByTestId('intro-learned')).toBeTruthy();
  });

  it('on returning to the tab mid-intro the same card starts at side 1 and the word is spoken once', async () => {
    const view = render(<PcicScreen />);
    await flush();
    fireEvent.press(view.getByTestId('intro-word'));
    expect(view.getByTestId('intro-translation')).toBeTruthy();
    mockSpeak.mockClear();
    act(() => { mockFocus!(); });
    expect(view.UNSAFE_queryByType(ActivityIndicator)).toBeNull();
    await flush();
    await waitFor(() => expect(view.getByTestId('intro-word')).toHaveTextContent('vida'));
    expect(view.queryByTestId('intro-translation')).toBeNull();
    expect(mockSpeak).toHaveBeenCalledTimes(1);
    expect(mockSpeak.mock.calls[0][0]).toBe('vida');
  });

  it('with the switch off the typing card is back and the prompt is read', async () => {
    await getDb().setIntroCard(false);
    const view = render(<PcicScreen />);
    await flush();
    expect(view.queryByTestId('intro-word')).toBeNull();
    expect(view.UNSAFE_queryByType(TextInput)).not.toBeNull();
    expect(mockSpeak).toHaveBeenCalledWith('life', 'en-US');
  });
});
