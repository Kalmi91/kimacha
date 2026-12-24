// Everything of the app that makes a sound or opens the microphone reports it, so the Listening player pauses.
jest.mock('@/lib/chimePlayer', () => ({ makeChimePlayer: () => ({ addListener: () => ({ remove() {} }), play() {}, pause() {}, remove() {} }) }));
jest.mock('@/lib/voiceSamplePlayer', () => ({ makeSamplePlayer: () => ({ addListener: () => ({ remove() {} }), play() {}, pause() {}, remove() {} }) }));
let mockStatus: (s: object) => void = () => {};
jest.mock('expo-audio', () => ({ createAudioPlayer: () => ({ addListener: (_: string, fn: (s: object) => void) => { mockStatus = fn; } }) }));

import { act, renderHook } from '@testing-library/react-native';

import { playChime } from '@/lib/chime';
import { makeListeningPlayer } from '@/lib/listeningPlayer';
import { useRecognizer } from '@/lib/speechRecognition';
import { setSpeechStatus } from '@/lib/speechStatus';
import { playVoiceSample } from '@/lib/voiceSample';
import { onOtherAudio } from '../audioInterrupt';

const heard = jest.fn();
beforeEach(() => {
  jest.useFakeTimers();
  heard.mockClear();
  onOtherAudio(heard);
});
afterEach(() => jest.useRealTimers());

it('a read-aloud, not its end', () => {
  setSpeechStatus(1, 'loading', 'hola');
  expect(heard).toHaveBeenCalledTimes(1);
  heard.mockClear();
  setSpeechStatus(1, 'idle');
  expect(heard).not.toHaveBeenCalled();
});

it('a sound and a voice sample', () => {
  playChime();
  expect(heard).toHaveBeenCalledTimes(1);
  playVoiceSample('es', 'kokoro', 'f');
  expect(heard).toHaveBeenCalledTimes(2);
});

it('the microphone', async () => {
  const { result } = renderHook(() => useRecognizer('es-MX'));
  await act(() => result.current.start());
  expect(heard).toHaveBeenCalledTimes(1);
});

it('a recording of the Speak tab, when it plays and not when it is opened', () => {
  makeListeningPlayer('es-taxi');
  mockStatus({ playing: false });
  expect(heard).not.toHaveBeenCalled();
  mockStatus({ playing: true });
  mockStatus({ playing: true });
  expect(heard).toHaveBeenCalledTimes(1);
});
