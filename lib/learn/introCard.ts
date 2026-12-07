// The A1 beginner intro card (Learn tab): a brand-new A1 word is first SHOWN in three sides, by tapping, and marked
// learned, before it is ever typed. Pure helpers: when the card shows, and what its sides hold.
import type { PcicItem, PcicKind, PcicLevel } from '@/data/pcic';
import type { WordImage } from '@/data/wordImages';
import type { Lang } from '@/lib/languagePair';
import { exampleIn, firstForm, wordIn } from '@/lib/pcicItemText';
import type { Sm2State } from '@/lib/sm2';

/** Only A1, only a card that was never asked, only with the switch on. A whole-sentence card keeps the typing card. */
export function shouldIntro(level: PcicLevel, state: Sm2State | undefined, enabled: boolean, kind?: PcicKind): boolean {
  return enabled && level === 'A1' && state === 'new' && kind !== 'sentence';
}

export interface IntroSides {
  /** Side 1: the target-language word, spelled as the deck has it. */
  word: string;
  /** Side 2: the same word in the learner's language. */
  translation: string;
  /** Side 3: the example sentence and its translation; absent on a card that has no example in both languages. */
  example?: { text: string; translation: string };
  /** Side 3: the card's image, when it has one (A1 Spanish cards only so far). */
  image?: WordImage;
}

/** What the three sides show for one card in one language pair; null when the card cannot be shown (no word or no translation). */
export function introSides(item: PcicItem, target: Lang, source: Lang): IntroSides | null {
  const word = wordIn(item, target)?.trim();
  const translation = wordIn(item, source)?.trim();
  if (!word || !translation) return null;
  const text = exampleIn(item, target)?.trim();
  const exampleTranslation = exampleIn(item, source)?.trim();
  return {
    word,
    translation,
    example: text && exampleTranslation ? { text, translation: exampleTranslation } : undefined,
    image: item.image,
  };
}

/** The text the speaker reads for side 1: the first form of the word, without a German gloss or alternatives. */
export function introSpokenWord(item: PcicItem, target: Lang): string | undefined {
  const word = wordIn(item, target);
  return word ? firstForm(word, target) : undefined;
}
