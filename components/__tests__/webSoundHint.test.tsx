// Feedback row 768 (web, en→hu A1): "... And haven't figured out yet how i get sound . I have to change something in
// my setting." On the web a card's own read-aloud was silent with nothing on the card to say why: it waits for the
// first touch (lib/speech.ts speakAuto), the browser has no voice for the language (noVoice), or the browser has no
// speechSynthesis at all (noEngine). The card now says it in one short line; Android shows nothing new.

jest.mock('expo-speech', () => ({
  speak: jest.fn(), stop: jest.fn(), getAvailableVoicesAsync: jest.fn(),
}));
jest.mock('@/lib/neuralModels', () => ({
  neuralPackFile: jest.fn(() => null), neuralSentenceFile: jest.fn(() => null), neuralEngineFor: jest.fn(() => null), chosenNeuralEngine: jest.fn(() => 'kokoro'),
}));
jest.mock('expo-router', () => ({ router: { push: jest.fn() } }));

import { act, render } from '@testing-library/react-native';
import { Platform } from 'react-native';
import * as Speech from 'expo-speech';

import Colors from '@/constants/Colors';
import BeginnerCard from '@/components/learn/BeginnerCard';
import { loadVoices, noteSpeechTouch, resetVoiceCache } from '@/lib/speech';
import { setLanguage } from '@/lib/i18n';
import * as webVoices from '@/lib/webVoices';

const speech = Speech as jest.Mocked<typeof Speech>;
const originalOS = Platform.OS;
const synthDescriptor = Object.getOwnPropertyDescriptor(globalThis, 'speechSynthesis');

function Card({ target = 'hu' as const }: { target?: 'hu' | 'es' }) {
  return (
    <BeginnerCard
      sides={{ word: 'alma', translation: 'apple' }}
      target={target}
      colors={Colors.light}
      onLearned={jest.fn()}
      onNotYet={jest.fn()}
      onDockHeight={jest.fn()}
      dockH={0}
    />
  );
}

beforeEach(() => {
  jest.clearAllMocks();
  resetVoiceCache();
  setLanguage('en');
  (Platform as { OS: string }).OS = 'web';
  Object.defineProperty(globalThis, 'speechSynthesis', { value: {}, configurable: true, writable: true });
  speech.getAvailableVoicesAsync.mockResolvedValue([{ language: 'hu-HU', identifier: 'hu' }] as Speech.Voice[]);
});

afterEach(() => {
  setLanguage('en');
  (Platform as { OS: string }).OS = originalOS;
  if (synthDescriptor) Object.defineProperty(globalThis, 'speechSynthesis', synthDescriptor);
  else Reflect.deleteProperty(globalThis, 'speechSynthesis');
});

describe('web card: why the read-aloud cannot be heard (row 768)', () => {
  it('(a) before the first touch the card says a tap turns the sound on, and the line goes after the touch', () => {
    const view = render(<Card />);
    expect(view.getByText('Tap 🔊 to turn on sound.')).toBeTruthy();
    act(() => noteSpeechTouch());
    expect(view.queryByTestId('web-sound-hint')).toBeNull();
    // its space stays: nothing moves under the finger, so the first tap reaches its button
    expect(view.getByTestId('web-sound-hint-space', { includeHiddenElements: true })).toHaveStyle({ opacity: 0 });
  });

  it('(b) a browser whose voice list has no voice for the language names the missing language', async () => {
    speech.getAvailableVoicesAsync.mockResolvedValue([{ language: 'en-US', identifier: 'en' }] as Speech.Voice[]);
    act(() => noteSpeechTouch());
    const view = render(<Card />);
    await act(async () => {});
    expect(view.queryByTestId('web-sound-hint')).toBeNull(); // the voice list is not known yet
    await act(async () => { await loadVoices(); });
    expect(view.getByText('This browser has no Hungarian voice.')).toBeTruthy();
  });

  it('(b) the missing voice wins over the tap line: a tap would not help', async () => {
    speech.getAvailableVoicesAsync.mockResolvedValue([{ language: 'en-US', identifier: 'en' }] as Speech.Voice[]);
    await act(async () => { await loadVoices(); });
    const view = render(<Card target="es" />);
    await act(async () => {});
    expect(view.getByText('This browser has no Spanish voice.')).toBeTruthy();
    expect(view.queryByText('Tap 🔊 to turn on sound.')).toBeNull();
  });

  it('a word the site has its own recording of needs no browser voice', async () => {
    speech.getAvailableVoicesAsync.mockResolvedValue([{ language: 'en-US', identifier: 'en' }] as Speech.Voice[]);
    const clip = jest.spyOn(webVoices, 'hasWebClip').mockResolvedValue(true);
    act(() => noteSpeechTouch());
    await act(async () => { await loadVoices(); });
    const view = render(<Card />);
    await act(async () => {});
    expect(clip).toHaveBeenCalledWith('hu', 'alma');
    expect(view.queryByTestId('web-sound-hint')).toBeNull();
    clip.mockRestore();
  });

  it('(c) a browser without speechSynthesis says it cannot read aloud', async () => {
    Reflect.deleteProperty(globalThis, 'speechSynthesis');
    act(() => noteSpeechTouch());
    const view = render(<Card />);
    await act(async () => {}); // the lookup of the site's recording
    expect(view.getByText('This browser cannot read aloud.')).toBeTruthy();
  });

  it('the line is in the interface language', async () => {
    setLanguage('hu');
    speech.getAvailableVoicesAsync.mockResolvedValue([{ language: 'en-US', identifier: 'en' }] as Speech.Voice[]);
    await act(async () => { await loadVoices(); });
    const view = render(<Card />);
    await act(async () => {}); // the lookup of the site's recording
    expect(view.getByText('Ebben a böngészőben nincs magyar hang.')).toBeTruthy();
  });

  it('a card that can be heard shows no line', async () => {
    act(() => noteSpeechTouch());
    await act(async () => { await loadVoices(); });
    const view = render(<Card />);
    await act(async () => {}); // the lookup of the site's recording
    expect(view.queryByTestId('web-sound-hint')).toBeNull();
  });

  it('Android: nothing changes, none of the three lines', async () => {
    (Platform as { OS: string }).OS = 'android';
    Reflect.deleteProperty(globalThis, 'speechSynthesis');
    speech.getAvailableVoicesAsync.mockResolvedValue([{ language: 'en-US', identifier: 'en' }] as Speech.Voice[]);
    await act(async () => { await loadVoices(); });
    const view = render(<Card />);
    await act(async () => {}); // the lookup of the site's recording
    expect(view.queryByTestId('web-sound-hint')).toBeNull();
  });
});
