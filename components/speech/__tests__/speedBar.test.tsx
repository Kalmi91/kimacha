// The speed of a story in the four looks is one bar: drag, tap, arrow keys and screen-reader steps, on the steps of RATES,
// saved once when the finger lifts. An old look keeps the nine buttons. Also: the XP chip stands in the title row there.
jest.mock('@/lib/speech', () => ({ ...require('@/test-utils/mocks').speechMock(), stop: jest.fn() }));
jest.mock('expo-router', () => {
  const React = require('react');
  return { useFocusEffect: (cb: () => void | (() => void)) => React.useEffect(() => cb(), []) };
});
jest.mock('@/lib/listening/audiobookConfig', () => ({ AUDIOBOOK_CATALOGUE_URL: '' }));
jest.mock('@/lib/listening/audio', () => ({ makePlayer: jest.fn(), setBackgroundAudio: jest.fn() }));
jest.mock('@/lib/buildFlavor', () => ({ IS_PLAY_BUILD: false, FEEDBACK_URL: 'https://example.test/feedback' }));

const mockPlayer = {
  play: jest.fn(),
  pause: jest.fn(),
  seekTo: jest.fn(() => Promise.resolve()),
  setPlaybackRate: jest.fn(),
  remove: jest.fn(),
  shouldCorrectPitch: false,
  addListener: jest.fn(() => ({ remove: jest.fn() })),
};
jest.mock('@/lib/listeningPlayer', () => ({ makeListeningPlayer: () => mockPlayer }));
jest.mock('@/lib/resumeStore', () => {
  const real = jest.requireActual('@/lib/resumeStore');
  return { ...real, saveResumeValue: jest.fn(real.saveResumeValue) };
});

import { act, fireEvent, render, within } from '@testing-library/react-native';
import { StyleSheet } from 'react-native';

import ListeningScreen from '@/app/(tabs)/listening';
import { SKINS, type SkinId } from '@/constants/Skins';
import { getDb } from '@/lib/database';
import { loadResumeValue, saveResumeValue } from '@/lib/resumeStore';
import { GREETINGS, LISTENING_RATE_KEY } from '@/lib/speech/listening';
import { ThemeProvider } from '@/lib/ThemeContext';
import { makeFlush } from '@/test-utils/flush';

jest.setTimeout(60000);
const flush = makeFlush(20);
const WIDTH = 324; // thumb 24: the rail is 300 wide, one step 37.5

async function open(skin: SkinId) {
  await getDb().setSkin(skin);
  const view = render(
    <ThemeProvider>
      <ListeningScreen />
    </ThemeProvider>,
  );
  await flush();
  fireEvent.press(view.getByTestId('listening-choice-questions'));
  fireEvent.press(view.getByTestId(`speech-listen-card-${GREETINGS.id}`));
  await flush();
  return view;
}
type View = Awaited<ReturnType<typeof open>>;
const bar = (view: View) => view.getByTestId('speech-listen-speed');
const shown = (view: View) => view.getByTestId('speech-listen-speed-value').props.children;
const at = (step: number) => 12 + step * 37.5;
const touch = (x: number, y = 0) => ({ nativeEvent: { pageX: x + 20, pageY: y, locationX: x } });
const speeds = () => mockPlayer.setPlaybackRate.mock.calls.map((c) => c[0]);
const saves = () => (saveResumeValue as jest.Mock).mock.calls.filter((c) => c[1] === LISTENING_RATE_KEY).map((c) => c[2]);
const layout = (view: View) => fireEvent(bar(view), 'layout', { nativeEvent: { layout: { width: WIDTH, height: 44 } } });

async function drag(view: View, from: number, ...to: number[]) {
  const box = () => view.getByTestId('speech-listen-speed-drag').props;
  act(() => {
    expect(box().onStartShouldSetResponderCapture(touch(from))).toBe(false);
    expect(box().onMoveShouldSetResponderCapture(touch(from + 10, 2))).toBe(true);
    box().onResponderGrant(touch(from + 10, 2));
  });
  for (const x of to) act(() => { box().onResponderMove(touch(x)); });
  act(() => { box().onResponderRelease(touch(to[to.length - 1])); });
  await flush();
}

beforeEach(async () => {
  await saveResumeValue(getDb(), LISTENING_RATE_KEY, 1);
  jest.clearAllMocks();
});

it('a drag changes the voice while it moves, on the steps, and saves once at release; the next visit restores it', async () => {
  const view = await open('radio');
  layout(view);
  mockPlayer.setPlaybackRate.mockClear();
  await drag(view, at(3), at(4), at(6) + 5);
  expect(speeds()).toEqual(expect.arrayContaining([1.1, 1.3]));
  expect(speeds()[speeds().length - 1]).toBe(1.3);
  expect(saves()).toEqual([1.3]);
  expect(shown(view)).toBe('1.3x');
  view.unmount();
  const again = await open('radio');
  expect(shown(again)).toBe('1.3x');
  again.unmount();
});

it('a drag past either end stops at 0.7x and 1.5x', async () => {
  const view = await open('night');
  layout(view);
  await drag(view, at(3), -200);
  expect(shown(view)).toBe('0.7x');
  await drag(view, at(0), 900);
  expect(shown(view)).toBe('1.5x');
  expect(saves()).toEqual([0.7, 1.5]);
  view.unmount();
});

it('a vertical swipe is not taken from the page', async () => {
  const view = await open('edes');
  const box = view.getByTestId('speech-listen-speed-drag').props;
  box.onStartShouldSetResponderCapture(touch(100, 0));
  expect(box.onMoveShouldSetResponderCapture(touch(103, 30))).toBe(false);
  view.unmount();
});

it('a tap jumps there', async () => {
  const view = await open('vonal');
  layout(view);
  fireEvent.press(bar(view), { nativeEvent: { locationX: at(7) + 3 } });
  await flush();
  expect(shown(view)).toBe('1.4x');
  expect(saves()).toEqual([1.4]);
  expect(mockPlayer.setPlaybackRate).toHaveBeenLastCalledWith(1.4, 'high');
  view.unmount();
});

it('a mouse click on the web jumps there too', async () => {
  const view = await open('vonal');
  layout(view);
  // react-native-web hands onPress the DOM click: offsetX, no locationX
  fireEvent.press(bar(view), { nativeEvent: { offsetX: at(1) } });
  await flush();
  expect(shown(view)).toBe('0.8x');
  view.unmount();
});

it('screen reader steps and the arrow keys move it, and it says its value', async () => {
  const view = await open('radio');
  expect(bar(view).props.accessibilityRole).toBe('adjustable');
  expect(bar(view).props.accessibilityLabel).toContain('1x');
  fireEvent(bar(view), 'accessibilityAction', { nativeEvent: { actionName: 'increment' } });
  await flush();
  expect(shown(view)).toBe('1.1x');
  fireEvent(bar(view), 'accessibilityAction', { nativeEvent: { actionName: 'decrement' } });
  await flush();
  expect(shown(view)).toBe('1x');
  fireEvent(bar(view), 'keyDown', { key: 'ArrowRight', preventDefault: () => undefined });
  fireEvent(bar(view), 'keyDown', { key: 'ArrowRight', preventDefault: () => undefined });
  await flush();
  expect(shown(view)).toBe('1.2x');
  fireEvent(bar(view), 'keyDown', { key: 'ArrowLeft', preventDefault: () => undefined });
  await flush();
  expect(bar(view).props['aria-valuenow']).toBe(1.1);
  expect(bar(view).props['aria-valuemin']).toBe(0.7);
  expect(bar(view).props['aria-valuemax']).toBe(1.5);
  expect(bar(view).props['aria-valuetext']).toBe('1.1x');
  expect(await loadResumeValue(getDb(), LISTENING_RATE_KEY)).toBe(1.1);
  view.unmount();
});

it.each(['night', 'vonal', 'edes', 'radio', 'verseny', 'nepi'] as const)('%s: a bar instead of the buttons, 44 high, XP in the title row', async (skin) => {
  const view = await open(skin);
  expect(view.queryByTestId('speech-listen-rate-1')).toBeNull();
  expect(StyleSheet.flatten(bar(view).props.style).minHeight).toBeGreaterThanOrEqual(44);
  expect(within(view.getByTestId('speech-listen-top')).getByText(/XP/)).toBeTruthy();
  view.unmount();
});

it('an old look keeps the nine buttons and the XP chip on its own line', async () => {
  const view = await open('brutal');
  expect(view.queryByTestId('speech-listen-speed')).toBeNull();
  expect(view.getAllByTestId(/^speech-listen-rate-/)).toHaveLength(9);
  expect(within(view.getByTestId('speech-listen-top')).queryByText(/XP/)).toBeNull();
  view.unmount();
});

const style = (view: View, id: string) => StyleSheet.flatten(view.getByTestId(id).props.style);

it.each(['night', 'vonal', 'edes', 'radio', 'verseny', 'nepi'] as const)('%s: the empty time bar of the story is the pale track, the played part the progress colour', async (skin) => {
  const view = await open(skin);
  const colors = SKINS[skin].colors[SKINS[skin].modes[0]]!;
  expect(style(view, 'speech-listen-time-track').backgroundColor).toBe(colors.extra!.progressTrack);
  expect(style(view, 'speech-listen-time-track').borderColor).toBe(colors.extra!.barEdge);
  expect(style(view, 'speech-listen-time-fill').backgroundColor).toBe(colors.extra!.progressFill);
  view.unmount();
});

it('an old look keeps the frame colour on the time bar', async () => {
  const view = await open('brutal');
  const track = style(view, 'speech-listen-time-track');
  expect(track.borderWidth).toBeUndefined();
  expect(track.backgroundColor).not.toBe(style(view, 'speech-listen-time-fill').backgroundColor);
  view.unmount();
});
