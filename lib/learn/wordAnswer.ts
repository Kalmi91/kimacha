// Grading of a typed word card: on top of the letter-by-letter check (lib/pcicMatch.ts) the other right ways to write the
// SAME word count too: an English verb without "to", an English or Hungarian noun with or without its article, a contraction,
// a hyphen, a British spelling, "un perro" for "el perro", and the listed other names of the thing. What another word or another form is, is not decided here
// (lib/learn/otherCardWord.ts, lib/learn/otherForm.ts).
import type { PcicItem, PcicTarget } from '@/data/pcic';
import wordSynonyms from '@/data/wordSynonyms.json';
import { englishContractionReadings } from '@/lib/answerMatch';
import { americanSpelling } from '@/lib/englishSpelling';
import { gradePcicAnswer, pcicAlternatives, suggestedGrade, type PcicGrade } from '@/lib/pcicMatch';
import { wordIn } from '@/lib/pcicItemText';
import type { Pos } from '@/lib/pcicPos';

// Everyday or regional names of the same thing, per card (car: automobile; el carro: el coche; krumpli: burgonya).
const SYNONYMS: Record<string, string[] | undefined> = wordSynonyms;

const HU_VOWEL = /^[aáeéiíoóöőuúüű]/i;
const ES_INDEFINITE: Record<string, string[]> = { un: ['el'], una: ['la'], unos: ['los'], unas: ['las'] };

// "John's" is a possessive, "he's" a contraction: only the words that can carry a short "is / has" are read out.
const POSSESSIVE = /\b(?!(?:he|she|it|that|there|here|what|who|where|when|how)'s\b)[a-z]+'s\b/i;

function englishReadings(text: string, answer: string, pos: Pos | undefined): string[] {
  let body = americanSpelling(text.normalize('NFC').replace(/[’‘ʼ´`′]/g, "'").trim().toLowerCase().replace(/[?!.,;]+/g, ' ').trim());
  // "to" belongs to a verb and an article to a noun: "to work" is no answer to "work" (el trabajo), nor "the work" to "to work".
  const isVerb = pos === 'verb' || /^to\s/i.test(answer);
  if (isVerb) body = body.replace(/^to\s+(?=\S)/, '');
  else if (pos === 'noun' || /^the\s/i.test(answer)) body = body.replace(/^the\s+(?=\S)/, '');
  const spoken = POSSESSIVE.test(body) ? [body] : englishContractionReadings(body);
  return [...new Set(spoken.flatMap((r) => (r.includes('-') ? [r, r.replace(/-/g, ' '), r.replace(/-/g, '')] : [r])))];
}

/** The typed text without an "a / an" that the card's noun does not carry ("a dog" for "dog"). */
function withoutEnglishIndefinite(typed: string, answer: string, pos: Pos | undefined): string {
  return pos === 'noun' && !/^an?\s/i.test(answer) ? typed.trim().replace(/^an?\s+(?=\S)/i, '') : typed;
}

// The typed noun with the article the answer has, or without the one it lacks; a wrong article ("a alma") stays an error.
function hungarianReading(typed: string, answer: string, pos: Pos | undefined): string | null {
  if (pos !== 'noun') return null;
  const typedArticle = typed.trim().match(/^(az?)\s+(\S.*)$/i);
  const answerArticle = answer.match(/^(az?)\s+\S/i);
  if (typedArticle && !answerArticle) {
    return (typedArticle[1].toLowerCase() === 'az') === HU_VOWEL.test(typedArticle[2]) ? typedArticle[2] : null;
  }
  return !typedArticle && answerArticle ? `${answerArticle[1]} ${typed.trim()}` : null;
}

function spanishReadings(typed: string, pos: Pos | undefined): string[] {
  const indefinite = pos === 'noun' ? typed.trim().match(/^(una?|unos|unas)\s+(\S.*)$/i) : null;
  if (!indefinite) return [];
  const [, article, noun] = indefinite;
  const definite = ES_INDEFINITE[article.toLowerCase()];
  // el agua, el hacha: feminine nouns that begin with a stressed a
  const swapped = article.toLowerCase() === 'una' && /^h?[aá]/i.test(noun) ? [...definite, 'el'] : definite;
  return swapped.map((a) => `${a} ${noun}`);
}

/** Grades a typed word like gradePcicAnswer, and takes the same word written another right way as right. */
export function gradeWordAnswer(typed: string, answer: string, strictAccents: boolean, target: PcicTarget, pos?: Pos): PcicGrade {
  const plain = gradePcicAnswer(typed, answer, strictAccents, target);
  if (target === 'de' || typed.trim() === '' || suggestedGrade(plain) === 'good') return plain;
  for (const alt of pcicAlternatives(answer)) {
    const pairs: [string, string][] = target === 'en'
      ? englishReadings(withoutEnglishIndefinite(typed, alt, pos), alt, pos).flatMap((a) => englishReadings(alt, alt, pos).map((b): [string, string] => [a, b]))
      : target === 'hu'
        ? [hungarianReading(typed, alt, pos)].flatMap((a): [string, string][] => (a ? [[a, alt]] : []))
        : spanishReadings(typed, pos).map((a): [string, string] => [a, alt]);
    for (const [a, b] of pairs) {
      const grade = gradePcicAnswer(a, b, strictAccents, target);
      if (a !== '' && suggestedGrade(grade) === 'good') return { ...grade, best: alt };
    }
  }
  return plain;
}

/** Grades a typed word against its card: the card's word in any right spelling, or one of its listed synonyms. */
export function gradeCardAnswer(typed: string, item: PcicItem, strictAccents: boolean, target: PcicTarget): PcicGrade {
  const answer = wordIn(item, target) ?? '';
  const own = gradeWordAnswer(typed, answer, strictAccents, target, item.pos);
  if (typed.trim() === '' || suggestedGrade(own) === 'good') return own;
  const known = (SYNONYMS[item.id] ?? []).some((word) => suggestedGrade(gradeWordAnswer(typed, word, strictAccents, target, item.pos)) === 'good');
  return known ? { match: 'exact', best: pcicAlternatives(answer)[0] } : own;
}
