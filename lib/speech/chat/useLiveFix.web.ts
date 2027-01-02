import type { LiveFix } from './liveFix';

/** María's chat is never on the web (talkAvailable in lib/speech/talk/config.ts), so the word lists stay out of the web's entry file. */
export function useLiveFix(_text: string): LiveFix | null {
  return null;
}
