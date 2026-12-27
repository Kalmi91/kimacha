import { PCIC_LEVELS, pcicItemsForLevel, type PcicItem, type PcicTarget } from '@/data/pcic';
import type { Lang } from '@/lib/languagePair';
import { gradePcicAnswer, suggestedGrade } from '@/lib/pcicMatch';
import { wordIn } from '@/lib/pcicItemText';

// The alternatives of a prompt (split at " / ", and at a comma or semicolon outside parentheses: "to know, can"), without
// punctuation. The parentheses' text stays: it tells two meanings apart.
const meanings = (text: string | undefined) => (text ?? '').split(/ \/ |[,;] (?![^(]*\))/)
  .map((a) => a.normalize('NFC').toLowerCase().replace(/[.,;:!?¡¿"'„“”‘’()]/g, (c) => (c === '(' || c === ')' ? c : '')).trim())
  .filter(Boolean);

// The headword of ANOTHER card of the deck with the same prompt that `typed` is a right answer to, or null.
// A plain scan at Check time (nothing is kept in memory): the cheap prompt side first, only the matches are graded.
export function otherCardWord(typed: string, item: PcicItem, promptLang: Lang, target: PcicTarget, strictAccents: boolean): string | null {
  if (target !== 'hu') return null;
  const right = (headword: string) => {
    const grade = gradePcicAnswer(typed, headword, strictAccents, target);
    return suggestedGrade(grade) === 'good' ? grade.best : null;
  };
  if (right(item.hu ?? '') !== null) return null;
  const asked = new Set(meanings(wordIn(item, promptLang)));
  for (const level of PCIC_LEVELS) {
    for (const other of pcicItemsForLevel(level)) {
      if (other.id === item.id || !meanings(wordIn(other, promptLang)).some((m) => asked.has(m))) continue;
      const best = right(other.hu ?? '');
      if (best !== null) return best;
    }
  }
  return null;
}
