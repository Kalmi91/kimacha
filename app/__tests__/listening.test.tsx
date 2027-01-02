// The Listening screen: the recordings of the target language by level, the player on top, the day's 60 minutes; and its entry on the
// Practice tab. The player is the real one (lib/listening/player.ts) on a stubbed expo-audio player.
const mockBack = jest.fn();
jest.mock('@/lib/listening/audiobookConfig', () => ({ AUDIOBOOK_CATALOGUE_URL: '' }));
jest.mock('expo-router', () => ({
  useRouter: () => ({ back: mockBack }),
  useFocusEffect: (cb: () => void) => {
    const { useEffect } = require('react');
    useEffect(cb, [cb]);
  },
}));
let mockStatus: (s: object) => void = () => {};
const mockPlayer = {
  play: jest.fn(), pause: jest.fn(), replace: jest.fn(), seekTo: jest.fn(async () => {}), setPlaybackRate: jest.fn(),
  setActiveForLockScreen: jest.fn(), updateLockScreenMetadata: jest.fn(),
  addListener: (_: string, fn: (s: object) => void) => { mockStatus = fn; },
};
jest.mock('@/lib/listening/audio', () => ({ makePlayer: () => mockPlayer, setBackgroundAudio: jest.fn(async () => {}) }));

import { BackHandler } from 'react-native';
import { act, fireEvent } from '@testing-library/react-native';

import ListeningScreen from '../(tabs)/listening';
import { getDb } from '@/lib/database';
import { setLanguage } from '@/lib/i18n';
import { saveResumeValue } from '@/lib/resumeStore';
import { localDateString } from '@/lib/usageStats';
import { renderScreen } from '@/test-utils/renderScreen';

const open = async (source: string, target: string) => {
  await getDb().setOnboarding(source, target);
  setLanguage(source);
  const view = await renderScreen(<ListeningScreen />, 30);
  await view.findByTestId('listening-goal');
  return view;
};

/** Opens the long recordings at a level. */
const long = (view: Awaited<ReturnType<typeof open>>, level: string) => {
  fireEvent.press(view.getByTestId('listening-choice-long'));
  fireEvent.press(view.getByTestId(`speech-level-${level}`));
};

beforeEach(() => jest.clearAllMocks());
afterAll(() => setLanguage('en'));

it('shows the count of the day and the recordings of each level, plays the tapped one and pauses it', async () => {
  await getDb().setOnboarding('hu', 'es');
  await saveResumeValue(getDb(), 'listening-day', { date: localDateString(), seconds: 12 * 60 + 30 });
  const view = await open('hu', 'es');

  expect(view.getByTestId('listening-goal')).toHaveTextContent('12 / 60 perc');
  expect(view.queryAllByTestId(/^listening-track-/)).toHaveLength(0);
  let all = 0;
  fireEvent.press(view.getByTestId('listening-choice-long'));
  for (const level of ['A1', 'B1', 'B2', 'C1', 'A2']) {
    fireEvent.press(view.getByTestId(`speech-level-${level}`));
    const shown = view.getAllByTestId(/^listening-track-/).length;
    expect(shown).toBeGreaterThan(0);
    all += shown;
  }
  expect(all).toBe(17);

  fireEvent.press(view.getByTestId('listening-track-es-taxi'));
  expect(mockPlayer.play).toHaveBeenCalledTimes(1);
  expect(view.getByTestId('listening-now')).toHaveTextContent('Taxiban: hallgatás');
  expect(view.getByLabelText('Szünet')).toBeTruthy();

  act(() => mockStatus({ playing: true, currentTime: 65, duration: 157, didJustFinish: false, isLoaded: true, isBuffering: false }));
  expect(view.getByTestId('listening-elapsed')).toHaveTextContent('1:05');
  expect(view.getByTestId('listening-total')).toHaveTextContent('2:37');

  fireEvent.press(view.getByTestId('listening-forward'));
  expect(mockPlayer.seekTo).toHaveBeenLastCalledWith(80);
  fireEvent.press(view.getByTestId('listening-back'));
  expect(mockPlayer.seekTo).toHaveBeenLastCalledWith(65);

  fireEvent.press(view.getByTestId('listening-track-es-taxi'));
  expect(mockPlayer.pause).toHaveBeenCalledTimes(1);
  expect(view.getByLabelText('Lejátszás')).toBeTruthy();
});

it('seeks where the bar is let go', async () => {
  const view = await open('hu', 'es');
  long(view, 'B1');
  fireEvent.press(view.getByTestId('listening-track-es-lo'));
  const bar = view.getByTestId('listening-seek');
  fireEvent(bar, 'layout', { nativeEvent: { layout: { width: 200 } } });
  fireEvent(bar, 'responderGrant', { nativeEvent: { pageX: 70, locationX: 50 } });
  fireEvent(bar, 'responderMove', { nativeEvent: { pageX: 120, locationX: 3 } });
  expect(view.getByTestId('listening-elapsed')).toHaveTextContent('1:16');
  fireEvent(bar, 'responderRelease', { nativeEvent: { pageX: 120, locationX: 3 } });
  expect(mockPlayer.seekTo).toHaveBeenLastCalledWith(76.5);
});

it('keeps playing when the screen is left', async () => {
  const view = await open('hu', 'es');
  long(view, 'B1');
  fireEvent.press(view.getByTestId('listening-track-es-gustar'));
  mockPlayer.pause.mockClear();
  view.unmount();
  expect(mockPlayer.pause).not.toHaveBeenCalled();
});

it('opens on two choices; each has a way back, and what was started goes on from the first page', async () => {
  await getDb().setOnboarding('hu', 'en');
  await saveResumeValue(getDb(), 'listening-place', null);
  const view = await open('hu', 'en');
  expect(view.getByText('Hallgatás kérdésekkel')).toBeTruthy();
  expect(view.getByText('Hangoskönyvek, hosszú hallgatnivalók')).toBeTruthy();
  expect(view.queryByTestId('listening-play')).toBeNull();

  fireEvent.press(view.getByTestId('listening-choice-questions'));
  expect(view.getByTestId('speech-listen-card-en-cafe')).toBeTruthy();
  expect(view.queryByTestId('listening-choice-long')).toBeNull();
  fireEvent.press(view.getByLabelText('Vissza'));

  long(view, 'B1');
  // the list comes first: the player shows once something was started
  expect(view.queryByTestId('listening-play')).toBeNull();
  fireEvent.press(view.getByTestId('listening-track-en-upstairs'));
  fireEvent.press(view.getByTestId('listening-track-en-upstairs'));
  expect(view.getByTestId('listening-play')).toBeTruthy();
  fireEvent.press(view.getByLabelText('Vissza'));
  expect(view.getByTestId('listening-now')).toHaveTextContent(/./);
  expect(view.getByTestId('listening-play')).toBeTruthy();
});

it("Android's Back leads from a choice to the first page, and is left alone there", async () => {
  const handlers: (() => boolean | null | undefined)[] = [];
  const spy = jest.spyOn(BackHandler, 'addEventListener').mockImplementation((_, handler) => {
    handlers.push(handler);
    return { remove: () => handlers.splice(handlers.indexOf(handler), 1) };
  });
  const view = await open('hu', 'es');
  expect(handlers).toHaveLength(0);
  fireEvent.press(view.getByTestId('listening-choice-long'));
  expect(handlers).toHaveLength(1);
  act(() => { expect(handlers[0]()).toBe(true); });
  expect(view.getByTestId('listening-choice-long')).toBeTruthy();
  expect(handlers).toHaveLength(0);
  spy.mockRestore();
});

it('German has no recording: the questions say so, the long ones have no player', async () => {
  const view = await open('hu', 'de');
  fireEvent.press(view.getByTestId('listening-choice-questions'));
  expect(view.getByTestId('listening-empty')).toHaveTextContent('Ehhez a nyelvhez még nincs hanganyag.');
  fireEvent.press(view.getByLabelText('Vissza'));
  fireEvent.press(view.getByTestId('listening-choice-long'));
  expect(view.queryByTestId('listening-play')).toBeNull();
  expect(view.queryAllByTestId(/^listening-track-/)).toHaveLength(0);
});
