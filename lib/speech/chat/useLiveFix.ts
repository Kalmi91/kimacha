import { useEffect, useState } from 'react';
import { inSlices } from '@/lib/inSlices';
import { buildFixWords, liveFix, type FixWords, type LiveFix } from '@/lib/speech/chat/liveFix';

/** A finished word is looked at this long after the last letter, the one still at the end of the text only after a real stop. */
export const WORD_MS = 300;
export const PAUSE_MS = 1200;

/** The right form of a word that is surely wrong in the typed text, for the green line above the field; null mostly. */
export function useLiveFix(text: string): LiveFix | null {
  const [words, setWords] = useState<FixWords | null>(null);
  const [fix, setFix] = useState<LiveFix | null>(null);
  useEffect(() => {
    let here = true;
    void inSlices(buildFixWords()).then((built) => {
      if (here) setWords(built);
    });
    return () => {
      here = false;
    };
  }, []);
  useEffect(() => {
    if (!words) return;
    const timers = [
      setTimeout(() => setFix(liveFix(text, words, false)), WORD_MS),
      setTimeout(() => setFix(liveFix(text, words, true)), PAUSE_MS),
    ];
    return () => timers.forEach(clearTimeout);
  }, [text, words]);
  // the word was put right or the message was sent: the line goes at once
  return fix && text.toLowerCase().includes(fix.wrong) ? fix : null;
}
