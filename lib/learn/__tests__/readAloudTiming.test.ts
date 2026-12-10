// Feedback rows 549 and 560 (A1 en->es): a new card did not read itself aloud, and the example sentence came
// late after the word. The real lib/speech.ts runs here; only the engines under it are mocked.

jest.mock('expo-speech', () => ({
  speak: jest.fn(),
  stop: jest.fn(async () => {}),
  getAvailableVoicesAsync: jest.fn(),
}));
jest.mock('../../neuralModels', () => ({
  startNeural: jest.fn(async () => {}),
  neuralPackFile: jest.fn(() => null),
  neuralSentenceFile: jest.fn(() => null),
  neuralEngineFor: jest.fn(() => null),
  chosenNeuralEngine: jest.fn(() => 'kokoro'),
}));
jest.mock('../../neuralTts', () => ({
  speakNeural: jest.fn(async () => ({ firstChunkMs: 1, generatedMs: 2, audioMs: 3, peak: 0.5 })),
  stopNeural: jest.fn(),
}));
jest.mock('../../packAudio', () => ({
  playPackFile: jest.fn(),
  stopPack: jest.fn(),
}));

import * as Speech from 'expo-speech';
import type { PcicItem } from '@/data/pcic';
import { resetVoiceCache, speakAuto, stop } from '@/lib/speech';
import * as models from '../../neuralModels';
import * as pack from '../../packAudio';
import { speakRevealed } from '../speakRevealed';

const speech = Speech as jest.Mocked<typeof Speech>;
const packFile = models.neuralPackFile as jest.Mock;
const sentenceFile = models.neuralSentenceFile as jest.Mock;
const playPack = pack.playPackFile as jest.Mock;

const EXAMPLE = 'La vida es bella.';
const ITEM = { id: 'o93', es: 'vida', en: 'life', kind: 'word', exampleEs: EXAMPLE } as unknown as PcicItem;

beforeEach(() => {
  jest.useFakeTimers();
  jest.clearAllMocks();
  resetVoiceCache(); // as right after the app opens: nothing touched yet
});
afterEach(() => {
  stop();
  jest.useRealTimers();
});

describe('row 549: the next card reads itself aloud after a Check sent with the keyboard', () => {
  it('a Check by Enter counts as the first touch (the soft keyboard never reaches the root layout)', async () => {
    speakAuto('life', 'en-US');
    await jest.advanceTimersByTimeAsync(0); // the phone speaks once the stop before it has settled
    expect(speech.speak).not.toHaveBeenCalled(); // opening the app stays silent
    speakRevealed('vida', ITEM, 'es'); // the learner typed the answer and pressed Enter
    await jest.advanceTimersByTimeAsync(0);
    expect(speech.speak).toHaveBeenCalledWith('vida', expect.objectContaining({ language: 'es-MX' }));
    speech.speak.mockClear();
    speakAuto('house', 'en-US'); // the next card's prompt
    await jest.advanceTimersByTimeAsync(0);
    expect(speech.speak).toHaveBeenCalledWith('house', expect.objectContaining({ language: 'en-US' }));
  });
});

describe('row 560: the example sentence follows the word at once when its recording is ready', () => {
  it('starts within 300 ms of the word ending', async () => {
    packFile.mockImplementation((_lang: string, text: string) => (text === 'vida' ? '/pack/es/vida.mp3' : null));
    sentenceFile.mockImplementation((_lang: string, text: string) => (text === EXAMPLE ? '/sentences/es/1.mp3' : null));
    speakRevealed('vida', ITEM, 'es');
    await jest.advanceTimersByTimeAsync(0);
    expect(playPack).toHaveBeenCalledTimes(1);
    expect(playPack.mock.calls[0][0]).toBe('/pack/es/vida.mp3');
    (playPack.mock.calls[0][1].onDone as () => void)(); // the word's recording ended
    await jest.advanceTimersByTimeAsync(300);
    expect(playPack).toHaveBeenCalledTimes(2);
    expect(playPack.mock.calls[1][0]).toBe('/sentences/es/1.mp3');
  });
});
