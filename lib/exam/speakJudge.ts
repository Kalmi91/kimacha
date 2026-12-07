// The verdict of the exam speak task: right when the word-by-word rule (compareDictation) says so OR the Speak tab's judge
// (matchSpoken: extra words, digits for number words, "uno" for "un/una") accepts it. The softer judge covers Spanish and German
// targets only; other targets keep the old rule. The "Accents count" setting is passed through, so a missing accent stays wrong
// when it is on. compareDictation is unchanged; only the `correct` flag is lifted.
import { matchSpoken } from '@/lib/practice/situationMatch';
import { compareDictation, type DictationResult } from './dictation';

export function speakVerdict(
  typed: string,
  expected: string,
  { strictAccents, targetLang }: { strictAccents: boolean; targetLang: string },
): DictationResult {
  const r = compareDictation(typed, expected, { strictAccents, subjectDrop: targetLang === 'es' });
  if (r.correct || (targetLang !== 'es' && targetLang !== 'de')) return r;
  return matchSpoken(typed, [expected], { lang: targetLang, strictAccents }).right ? { ...r, correct: true } : r;
}
