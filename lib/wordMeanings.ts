// The meanings a card's text names, for telling whether two cards ask for the same thing. Pure text logic, no data.
import type { PcicItem } from '@/data/pcic';
import type { Lang } from '@/lib/languagePair';
import { wordIn } from '@/lib/pcicItemText';

// An article that says nothing about the meaning ("the umbrella" = "umbrella"). Spanish and German articles stay:
// they tell words apart (el / la capital, der / die Leiter).
const PLAIN_ARTICLE: Partial<Record<Lang, RegExp>> = { en: /^the (?=\S)/, hu: /^az? (?=\S)/ };

/** The alternatives of a text: split at " / ", and at a comma or semicolon outside parentheses ("to know, can"). */
export const splitMeanings = (text: string): string[] =>
  text.split(/ \/ |[,;] (?![^(]*\))/).map((a) => a.trim()).filter(Boolean);

/** The meanings of a prompt in a comparable form: lower case, no punctuation, no plain article. The parentheses' text stays: it tells two meanings apart. */
export function meaningsOf(text: string | undefined, lang: Lang): string[] {
  const article = PLAIN_ARTICLE[lang];
  return splitMeanings(text ?? '')
    .map((a) => a.normalize('NFC').toLowerCase().replace(/[.,;:!?¡¿"'„“”‘’]/g, '').trim())
    .map((a) => (article ? a.replace(article, '') : a))
    .filter(Boolean);
}

const withoutNote = (meaning: string) => meaning.replace(/\s*\([^)]*\)/g, '').trim() || meaning;

/**
 * Two cards that cannot stand side by side in a choice or matching task: they share a meaning in one of the two languages
 * (difícil / duro for "nehéz"), so more than one option would be right. The notes in parentheses do not save them.
 */
export function shareMeaning(a: PcicItem, b: PcicItem, langs: readonly Lang[]): boolean {
  return langs.some((lang) => {
    const own = new Set(meaningsOf(wordIn(a, lang), lang).map(withoutNote));
    return meaningsOf(wordIn(b, lang), lang).some((m) => own.has(withoutNote(m)));
  });
}
