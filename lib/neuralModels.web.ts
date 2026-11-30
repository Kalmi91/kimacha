// Web twin of lib/neuralModels.ts: the better voice's engines do not exist here (the Settings row is hidden,
// `supported` is false). The site plays the recordings of lib/webVoices.ts and keeps the browser's own speech for the rest.

import { useSyncExternalStore } from 'react';
import { DEFAULT_ENGINES, type NeuralEngine, type NeuralLang, type SpeakerChoice, type VoiceGender } from './neuralVoices';
import { setSpeakerChoice } from './voicePreference';
import type { NeuralState } from './neuralModels';
import { warmWebVoices, webClipRef } from './webVoices';

warmWebVoices();

const state: NeuralState = {
  supported: false,
  ready: true,
  enabled: false,
  engines: { ...DEFAULT_ENGINES },
  installed: {},
  download: { running: false, percent: 0, phase: 'download', failed: [] },
  issues: {},
};

export function getNeuralState(): NeuralState {
  return state;
}

export function useNeuralState(): NeuralState {
  return useSyncExternalStore(() => () => {}, () => state, () => state);
}

export async function startNeural(): Promise<void> {}

export function neuralEngineFor(_lang: NeuralLang): NeuralEngine | null {
  return null;
}

export function neuralFallbackEngine(_lang: NeuralLang, _failed: NeuralEngine): NeuralEngine | null {
  return null;
}

export function noteNeuralOk(_lang: NeuralLang, _engine: NeuralEngine): void {}

export async function releaseStandIns(_except?: NeuralLang): Promise<void> {}

export function noteNeuralTrouble(_lang: NeuralLang, _engine: NeuralEngine, _kind: 'slow' | 'failed'): void {}

export function neuralPackFile(lang: NeuralLang, text: string, gender?: VoiceGender): string | null {
  return webClipRef(lang, text, gender);
}

export function neuralSentenceFile(_lang: NeuralLang, _text: string, _gender?: VoiceGender): string | null {
  return null;
}

export function setNeuralSpeaker(lang: NeuralLang, choice: SpeakerChoice): void {
  setSpeakerChoice(lang, choice); // in memory only: nothing is saved on the web
}

export function chosenNeuralEngine(_lang: NeuralLang): NeuralEngine {
  return 'kokoro'; // on web this only means "ask for a recording first", see the gate in speech.ts
}

export async function setNeuralEnabled(_enabled: boolean): Promise<void> {}

export async function setNeuralEngine(_lang: NeuralLang, _engine: NeuralEngine): Promise<void> {}

export async function downloadNeural(): Promise<void> {}
