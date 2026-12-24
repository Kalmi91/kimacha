// The Listening screen: the recordings of the target language by level, the player on top, the day's 60 minutes; and its entry on the
// Practice tab. The player is the real one (lib/listening/player.ts) on a stubbed expo-audio player.
const mockPush = jest.fn();
const mockBack = jest.fn();
jest.mock('@/lib/listening/audiobookConfig', () => ({ AUDIOBOOK_CATALOGUE_URL: '' }));
jest.mock('expo-router', () => ({
  useRouter: () => ({ back: mockBack, push: mockPush }),
  router: { push: (href: string) => mockPush(href) },
  useFocusEffect: (cb: () => void) => {
    const { useEffect } = require('react');
    useEffect(cb, []);
  },
}));
let mockStatus: (s: object) => void = () => {};
const mockPlayer = {
  play: jest.fn(), pause: jest.fn(), replace: jest.fn(), seekTo: jest.fn(async () => {}), setPlaybackRate: jest.fn(),
  setActiveForLockScreen: jest.fn(), updateLockScreenMetadata: jest.fn(),
  addListener: (_: string, fn: (s: object) => void) => { mockStatus = fn; },
};
jest.mock('@/lib/listening/audio', () => ({ makePlayer: () => mockPlayer, setBackgroundAudio: jest.fn(async () => {}) }));

import { act, fireEvent } from '@testing-library/react-native';

import ListeningScreen from '../listening';
import ListeningEntry from '@/components/listening/ListeningEntry';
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

beforeEach(() => jest.clearAllMocks());
afterAll(() => setLanguage('en'));

it('shows the count of the day and every Spanish recording, plays the tapped one and pauses it', async () => {
  await getDb().setOnboarding('hu', 'es');
  await saveResumeValue(getDb(), 'listening-day', { date: localDateString(), seconds: 12 * 60 + 30 });
  const view = await open('hu', 'es');

  expect(view.getByTestId('listening-goal')).toHaveTextContent('12 / 60 perc');
  expect(view.getAllByTestId(/^listening-track-/)).toHaveLength(17);
  for (const level of ['A1', 'A2', 'B1', 'B2', 'C1']) expect(view.getAllByText(level).length).toBeGreaterThan(0);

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
  fireEvent.press(view.getByTestId('listening-track-es-gustar'));
  mockPlayer.pause.mockClear();
  view.unmount();
  expect(mockPlayer.pause).not.toHaveBeenCalled();
});

it('German has no recording: the empty state, no player', async () => {
  const view = await open('hu', 'de');
  expect(view.getByTestId('listening-empty')).toHaveTextContent('Ehhez a nyelvhez még nincs hanganyag.');
  expect(view.queryByTestId('listening-play')).toBeNull();
  expect(view.queryAllByTestId(/^listening-track-/)).toHaveLength(0);
});

it('opens from the Practice tab', async () => {
  setLanguage('hu');
  const view = await renderScreen(<ListeningEntry />);
  fireEvent.press(view.getByText('Hallgatás'));
  expect(mockPush).toHaveBeenCalledWith('/listening');
});
