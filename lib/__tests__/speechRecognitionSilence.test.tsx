// lib/speechRecognition.ts: the silence setting of the start call.

import { act, renderHook } from '@testing-library/react-native';
import { ExpoSpeechRecognitionModule } from 'expo-speech-recognition';

import { useRecognizer } from '../speechRecognition';

const start = ExpoSpeechRecognitionModule.start as jest.Mock;
const base = { lang: 'es-MX', interimResults: false, continuous: false, maxAlternatives: 1 };

beforeEach(() => start.mockClear());

it('without silenceMs the start options are the plain ones', async () => {
  const { result } = renderHook(() => useRecognizer('es-MX'));
  await act(async () => result.current.start());
  expect(start.mock.calls[0][0]).toStrictEqual(base);
});

it('with silenceMs both Android silence lengths are passed', async () => {
  const { result } = renderHook(() => useRecognizer('es-MX', undefined, { silenceMs: 2500 }));
  await act(async () => result.current.start());
  expect(start.mock.calls[0][0]).toStrictEqual({
    ...base,
    androidIntentOptions: {
      EXTRA_SPEECH_INPUT_COMPLETE_SILENCE_LENGTH_MILLIS: 2500,
      EXTRA_SPEECH_INPUT_POSSIBLY_COMPLETE_SILENCE_LENGTH_MILLIS: 2500,
    },
  });
});
