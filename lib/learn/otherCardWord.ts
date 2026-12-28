// A typed answer that is right for the prompt but is not the word (or the form) the card teaches.
import { PCIC_LEVELS, pcicItemsForLevel, pcicItemsOfTarget, type PcicItem, type PcicTarget } from '@/data/pcic';
import hintSenses from '@/data/wordHintSenses.json';
import { isOtherForm } from '@/lib/learn/otherForm';
import { gradeCardAnswer, gradeWordAnswer } from '@/lib/learn/wordAnswer';
import type { Lang } from '@/lib/languagePair';
import { suggestedGrade } from '@/lib/pcicMatch';
import { wordIn } from '@/lib/pcicItemText';
import { meaningsOf, splitMeanings } from '@/lib/wordMeanings';

const TARGETS: readonly PcicTarget[] = ['es', 'en', 'hu', 'de'];
const RULED_OUT: Record<string, string[] | undefined> = hintSenses.ruledOut;
const FITTING: Record<string, string[] | undefined> = hintSenses.fitting;

const fold = (s: string) => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().trim();

// The longest word of every asked meaning: a card whose prompt has none of them cannot share a meaning, and is passed over cheaply.
const longestWord = (meaning: string) => (meaning.match(/[\p{L}\p{N}]+/gu) ?? []).reduce((a, b) => (b.length > a.length ? b : a), '');

/**
 * The hint sentence of a card picks one sense of its prompt. An English prompt names its senses, so another word is right unless
 * it is listed as ruled out; a Spanish prompt is one bare word ("la muñeca"), so only the listed words fit (data/wordHintSenses.json).
 */
function fitsHint(word: string, item: PcicItem, target: PcicTarget): boolean {
  if (!item.hint) return true;
  const listed = (list: string[] | undefined) => (list ?? []).some((w) => fold(w) === fold(word));
  return target === 'en' ? listed(FITTING[item.id]) : !listed(RULED_OUT[item.id]);
}

/**
 * The word of ANOTHER card with the same prompt that `typed` is a right answer to, or null. The learner's own deck comes first,
 * then the translations the other three decks carry. A plain scan at Check time (nothing is kept in memory): the cheap prompt
 * side first, only the matches are graded.
 */
export function otherCardWord(typed: string, item: PcicItem, promptLang: Lang, target: PcicTarget, strictAccents: boolean): string | null {
  const right = (headword: string, pos: PcicItem['pos']) => {
    const grade = gradeWordAnswer(typed, headword, strictAccents, target, pos);
    return suggestedGrade(grade) === 'good' ? grade.best : null;
  };
  if (typed.trim() === '' || suggestedGrade(gradeCardAnswer(typed, item, strictAccents, target)) === 'good') return null;
  // The card's own word with a wrong accent stays a mistake, also when another deck has that spelling (donde / dónde).
  if (suggestedGrade(gradeCardAnswer(typed, item, false, target)) === 'good') return null;
  const asked = new Set(meaningsOf(wordIn(item, promptLang), promptLang));
  const probes = [...asked].map(longestWord);
  const find = (cards: readonly PcicItem[], glossed: boolean): string | null => {
    for (const other of cards) {
      const prompt = wordIn(other, promptLang)?.normalize('NFC').toLowerCase();
      const word = wordIn(other, target);
      if (!prompt || !word || other.id === item.id || other.kind === 'sentence') continue;
      if (item.hint && item.pos && other.pos && item.pos !== other.pos) continue;
      if (!probes.some((p) => prompt.includes(p)) || !meaningsOf(prompt, promptLang).some((m) => asked.has(m))) continue;
      // A gloss lists its alternatives with commas ("company, enterprise"), a headword with " / ".
      for (const headword of glossed ? splitMeanings(word) : [word]) {
        const best = right(headword, other.pos);
        if (best !== null && fitsHint(best, item, target)) return best;
      }
    }
    return null;
  };
  for (const level of PCIC_LEVELS) {
    const best = find(pcicItemsForLevel(level), false);
    if (best !== null) return best;
  }
  for (const other of TARGETS) {
    const best = other === target ? null : find(pcicItemsOfTarget(other), true);
    if (best !== null) return best;
  }
  return null;
}

/** `form`: the card's own word in another form ("cansada" for "cansado"), else another word with the same meaning. */
export interface RightButOther { word: string; form: boolean }

/** What a typed answer that the card does not accept is right as, or null when it is a mistake. */
export function rightButOther(typed: string, item: PcicItem, promptLang: Lang, target: PcicTarget, strictAccents: boolean): RightButOther | null {
  if (item.kind === 'sentence') return null;
  if (isOtherForm(typed, item, promptLang, target, strictAccents)) return { word: typed.trim(), form: true };
  const word = otherCardWord(typed, item, promptLang, target, strictAccents);
  return word === null ? null : { word, form: false };
}

/** Whether a typed word is a right translation of the card's prompt at all: for a test, where there is no second try. */
export function isRightTranslation(typed: string, item: PcicItem, promptLang: Lang, target: PcicTarget, strictAccents: boolean): boolean {
  return suggestedGrade(gradeCardAnswer(typed, item, strictAccents, target)) === 'good'
    || rightButOther(typed, item, promptLang, target, strictAccents) !== null;
}
