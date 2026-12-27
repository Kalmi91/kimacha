import type { NeuralLang, VoiceGender } from './neuralVoices';

export interface SpeechRunSegment {
  text: string;
  locale: string;
  /** Voice pitch of the segment (1 = the engine's own); the practice exam gives each speaker a different one. */
  pitch?: number;
  /** m / f picks the male / female voice of the better voice; n or nothing leaves it to the text. */
  gender?: VoiceGender;
  /** A lesson's explanation is recorded in the learned language's voice too, so that one person reads the whole text. */
  recordedWith?: NeuralLang;
  /** The practice exam's dialogue speakers: never swapped for the other sex when the picked person has no recording. */
  strict?: boolean;
}

export interface BetterOptions {
  rate?: number;
  gender?: VoiceGender;
  /** The language whose recordings also hold this text, in the voice of that language; its own language's come after. */
  recordedWith?: NeuralLang;
  /** A line whose speaker must never be swapped for the other sex (the practice exam's dialogue): no fast fallback. */
  strict?: boolean;
  onDone?: () => void;
  onStopped?: () => void;
}
