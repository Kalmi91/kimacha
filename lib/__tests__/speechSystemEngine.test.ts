// speak() with `engine: 'system'` (the AI conversation's "phone's voice"): the phone speaks and the better voice (word pack,
// sentence engine) is not asked at all; without the option the old levels stay as they were.

jest.mock('expo-speech', () => ({
  speak: jest.fn(),
  stop: jest.fn(),
  getAvailableVoicesAsync: jest.fn(),
}));
jest.mock('../neuralModels', () => ({
  startNeural: jest.fn(async () => {}),
  neuralPackFile: jest.fn(() => null),
  neuralSentenceFile: jest.fn(() => null),
  neuralEngineFor: jest.fn(() => 'kokoro'),
  chosenNeuralEngine: jest.fn(() => 'kokoro'),
  neuralFallbackEngine: jest.fn(() => null),
  noteNeuralTrouble: jest.fn(),
  noteNeuralOk: jest.fn(),
  releaseStandIns: jest.fn(async () => {}),
}));
jest.mock('../neuralTts', () => ({
  speakNeural: jest.fn(async () => ({ firstChunkMs: 1, generatedMs: 2, audioMs: 3, peak: 0.5 })),
  stopNeural: jest.fn(),
}));
jest.mock('../packAudio', () => ({
  playPackFile: jest.fn(async () => {}),
  stopPack: jest.fn(),
}));

import * as Speech from 'expo-speech';
import { speak, stop, resetVoiceCache } from '@/lib/speech';
import * as models from '../neuralModels';
import * as engine from '../neuralTts';

const speech = Speech as jest.Mocked<typeof Speech>;
const speakNeural = engine.speakNeural as jest.Mock;
const engineFor = models.neuralEngineFor as jest.Mock;

beforeEach(() => {
  jest.clearAllMocks();
  resetVoiceCache();
  engineFor.mockReturnValue('kokoro');
});
afterEach(() => stop());

describe("speak(): engine 'system'", () => {
  it('speaks with the phone only: no engine is asked, the option does not reach the phone', () => {
    speak('Hola, ¿cómo estás?', 'es-MX', { gender: 'f', engine: 'system' });
    expect(speech.speak).toHaveBeenCalledTimes(1);
    expect(speech.speak).toHaveBeenCalledWith('Hola, ¿cómo estás?', expect.not.objectContaining({ engine: expect.anything() }));
    expect(engineFor).not.toHaveBeenCalled();
    expect(speakNeural).not.toHaveBeenCalled();
  });

  it('without the option the better voice is tried first, as before', () => {
    speak('Hola, ¿cómo estás?', 'es-MX', { gender: 'f' });
    expect(engineFor).toHaveBeenCalled();
    expect(speakNeural).toHaveBeenCalledTimes(1);
  });
});
