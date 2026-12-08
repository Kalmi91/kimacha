import { useEffect } from 'react';

import { speechLang } from '@/lib/languages';
import { speak, stopSpeaking } from '@/lib/speech';

type SpeakOptions = Parameters<typeof speak>[2];

// speak() in the learner's language: two arguments when there are no options, the same options object otherwise.
export function say(text: string, lang: string, options?: SpeakOptions): void {
  if (options === undefined) speak(text, speechLang(lang));
  else speak(text, speechLang(lang), options);
}

// Stops the read-aloud when the screen or component unmounts.
export function useStopSpeechOnLeave(): void {
  useEffect(() => () => stopSpeaking(), []);
}
