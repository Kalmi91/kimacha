import type { PcicItem, PcicTarget } from '@/data/pcic';
import { speechLang } from '@/lib/languages';
import { exampleIn } from '@/lib/pcicItemText';
import { say } from '@/lib/say';
import { noteSpeechTouch, speakSequence } from '@/lib/speech';

// After Check, after reading the word aloud, the example sentence
// is also spoken automatically in a chain, if the item has one (exampleEs/exampleEn).
// Both are spoken in the target language, not always Spanish. Shared by the Learn card and the missed-words screen.
export function speakRevealed(best: string, item: PcicItem | undefined, target: PcicTarget): void {
  // FB549: a Check is the learner's touch too. The soft keyboard's Enter never reaches the root layout's touch
  // observer, so a learner who typed and sent with Enter kept every next card silent after the app opened.
  noteSpeechTouch();
  const example = item ? exampleIn(item, target) : undefined;
  if (example) {
    speakSequence([
      { text: best, locale: speechLang(target) },
      { text: example, locale: speechLang(target) },
    ]);
  } else {
    say(best, target);
  }
}
