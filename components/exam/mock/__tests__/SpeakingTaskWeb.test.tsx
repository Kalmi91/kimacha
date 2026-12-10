// The speaking task of the mock exam on the web (feedback row 828, A2 speaking-2: "Not easy to record the speaking. And not
// much user friendly the place where we can write."). A computer has no keyboard microphone, so the web turn has its own
// microphone button that adds what was said to the answer; the answer field grows with its text from 4 to 7 lines as it does on
// a phone (the web text area does not grow by itself); on a wide screen the photo is not so tall that the question and the field
// are pushed out of view.

jest.mock('@/lib/speech', () => ({
  speak: jest.fn(),
  stop: jest.fn(),
}));

jest.mock('@/data/examPhotos', () => ({
  examPhoto: () => ({ source: 1, width: 1200, height: 800, author: 'A. Author', license: 'Public domain', sourceUrl: 'https://example.org' }),
}));

// the web test hooks read the page's address, which the test renderer has none of
jest.mock('@/lib/webTestHooks', () => ({ ...jest.requireActual('@/lib/webTestHooks'), getWebTestParams: () => null }));

import { act, fireEvent, render } from '@testing-library/react-native';
import { Dimensions, Platform, StyleSheet } from 'react-native';
import { ExpoSpeechRecognitionModule } from 'expo-speech-recognition';

import { lineHeight, spacing } from '@/constants/Theme';
import type { MockSpeakingTask } from '@/lib/exam/mock/types';
import { t } from '@/lib/i18n';
import { speechLang } from '@/lib/languages';
import { ThemeProvider } from '@/lib/ThemeContext';
import { makeFlush } from '@/test-utils/flush';
import SpeakingTask from '../SpeakingTask';

const { __emit } = require('expo-speech-recognition') as { __emit: (name: string, payload?: unknown) => void };
const flush = makeFlush(10);

const task = {
  id: 'speaking-2',
  skill: 'speaking',
  kind: 'speaking',
  instruction: 'Say what you see in the photo and answer the questions.',
  talkMinutes: [1, 2],
  choices: [
    {
      id: 'a',
      title: 'A family lunch',
      prompt: 'Look at the photo and say what you see.',
      photos: ['family-lunch'],
      turns: [
        { id: 't1', ask: 'What can you see in the photo?', minWords: 10, points: [], model: 'A family is having lunch at home.' },
        { id: 't2', ask: 'Who cooks in your family?', minWords: 10, points: [], model: 'My mother cooks.' },
      ],
    },
  ],
} as unknown as MockSpeakingTask;

const MIN = lineHeight.md * 4 + spacing.sm * 2 + 2;
const MAX = lineHeight.md * 7 + spacing.sm * 2 + 2;

const originalOS = Platform.OS;
const originalWindow = Dimensions.get('window');
afterEach(() => {
  Platform.OS = originalOS;
  act(() => Dimensions.set({ window: originalWindow }));
});

const mount = async (onAnswer = jest.fn(), answer: Record<string, unknown> = { choice: 'a', t1: 'There is a family.' }) => {
  const view = render(
    <ThemeProvider>
      <SpeakingTask task={task} answer={answer as never} onAnswer={onAnswer} target="hu" canSpeak glossary={[]} />
    </ThemeProvider>,
  );
  await flush();
  return view;
};

describe('the mock speaking task on the web (row 828)', () => {
  it('has its own microphone: a press listens in the learned language and what was said is added to the answer', async () => {
    Platform.OS = 'web';
    const onAnswer = jest.fn();
    // both questions answered: the card resumes on the last one, whose text the dictation continues
    const view = await mount(onAnswer, { choice: 'a', t1: 'There is a family.', t2: 'My mother cooks.' });
    expect(view.getByTestId('mock-speaking-ask').props.children).toBe('Who cooks in your family?');
    expect(view.getByTestId('mock-speaking-hint').props.children).toBe(t().mockExam.speakAnswerHintMic('hu'));
    fireEvent.press(view.getByTestId('mock-speaking-mic'));
    await flush();
    expect(ExpoSpeechRecognitionModule.start).toHaveBeenCalledWith(expect.objectContaining({ lang: speechLang('hu') }));
    act(() => {
      __emit('start');
      __emit('result', { isFinal: true, results: [{ transcript: 'Egy család ebédel' }] });
    });
    expect(onAnswer).toHaveBeenLastCalledWith('t2', 'My mother cooks. Egy család ebédel');
  });

  it('says why the microphone could not be used, and the field stays there for typing', async () => {
    Platform.OS = 'web';
    const view = await mount();
    fireEvent.press(view.getByTestId('mock-speaking-mic'));
    await flush();
    act(() => __emit('error', { error: 'not-allowed' }));
    expect(view.getByTestId('mock-speaking-mic-error').props.children).toBe(t().speechTab.micOff);
    expect(view.getByTestId('mock-speaking-answer')).toBeTruthy();
  });

  it('on a phone app the keyboard microphone stays the way to speak (no own button)', async () => {
    Platform.OS = 'android';
    const view = await mount();
    expect(view.queryByTestId('mock-speaking-mic')).toBeNull();
    expect(view.getByTestId('mock-speaking-hint').props.children).toBe(t().mockExam.speakAnswerHint('hu'));
  });

  it('the answer field grows with its text from 4 to 7 lines', async () => {
    Platform.OS = 'web';
    const view = await mount();
    const heightAfter = (h: number) => {
      fireEvent(view.getByTestId('mock-speaking-answer'), 'contentSizeChange', { nativeEvent: { contentSize: { width: 300, height: h } } });
      return StyleSheet.flatten(view.getByTestId('mock-speaking-answer').props.style).height;
    };
    expect(heightAfter(MIN + 40)).toBe(MIN + 40);
    expect(heightAfter(MAX + 200)).toBe(MAX);
  });

  it('on a wide screen the photo is at most half the window tall', async () => {
    Platform.OS = 'web';
    act(() => Dimensions.set({ window: { width: 1280, height: 800, scale: 2, fontScale: 1 } }));
    const view = await mount();
    const photo = StyleSheet.flatten(view.getByTestId('mock-speaking-photo-family-lunch').props.style);
    expect(photo.maxWidth / photo.aspectRatio).toBeLessThanOrEqual(400);
  });
});
