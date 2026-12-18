// Answer matching for the PCIC tab. The es form often carries a
// "/" alternative ("tocar/sentir frío") or a parenthesized optional
// part ("al final (de)"); both count as accepted forms. Accents
// count for spelling ("just the plain spelling of the words"), but a word-final ending/letter difference (e.g. "bueno"/"buena")
// matters grammatically, so it is
// wrong, not near, even if the edit distance is only 1.

import { germanReadings, germanRegionalVariants } from './answerMatch';
import { levenshtein } from './levenshtein';
import { stripTrailingPunct } from './charDiff';
import { huAltOrders, sameWordsHu } from './huWordOrder';
import type { Sm2Grade } from './sm2';
import spainForms from '@/data/words-open/spain-forms.json';

// Spanish forms used in Spain but not in Mexico (data/words-open/spain-forms.json). The course norm is
// Mexican, so an empty answer reveals a Mexican alternative when the card has one; the Spain form stays accepted.
const SPAIN_ONLY = new Set(spainForms.map((entry) => entry.form));
const isSpainOnly = (alt: string) =>
  SPAIN_ONLY.has(alt.normalize('NFC').toLowerCase().trim().replace(/^(el|la|los|las|un|una|unos|unas)\s+/, ''));

// question and exclamation marks, the period and the comma are never
// an error, neither at the start (¿ ¡), nor at the end (? ! .), nor mid-sentence (comma). The
// apostrophe and the hyphen stay (in English "don't", "well-known" they are part of the word).
// Hungarian is the exception: there hyphens, dashes and quote marks are compared in a tolerant reading too (see huReading).
const IGNORED_PUNCT = /[¿?¡!.,;:…]/g;

// A keyboard or a paste can send an accented letter decomposed (base letter + combining mark, NFD);
// composing it first (NFC) makes it equal to the same letter in the stored answer.
function normalize(s: string): string {
  return s.normalize('NFC').trim().toLowerCase().replace(IGNORED_PUNCT, ' ').replace(/\s+/g, ' ').trim();
}

const IGNORED_PUNCT_HU = /[?!.,;:…]/g;

// Hungarian readings: 'plain' as is; 'joined' drops the quote marks and every hyphen or dash;
// 'spaced' drops the quote marks and turns every hyphen or dash into a space.
type HuReading = 'plain' | 'joined' | 'spaced';
const HU_QUOTES = /["\u201E\u201D\u201C\u0027\u2019\u00AB\u00BB]/g;
const HU_DASHES = /[-\u2010\u2011\u2013\u2014]/g;

function huReading(s: string, reading: HuReading): string {
  if (reading === 'plain') return s;
  return s.replace(HU_QUOTES, '').replace(HU_DASHES, reading === 'joined' ? '' : ' ');
}

function normalizeHu(s: string, reading: HuReading = 'plain'): string {
  return huReading(s.normalize('NFC'), reading).trim().toLowerCase().replace(IGNORED_PUNCT_HU, ' ').replace(/\s+/g, ' ').trim();
}

function foldAccents(s: string): string {
  return s.normalize('NFD').replace(/[̀-ͯ]/g, '');
}

// Resolves a single parenthesized optional segment: one form is produced with the content and
// one without ("al final (de)" -> "al final de", "al final").
function expandParens(s: string): string[] {
  const match = s.match(/\s*\(([^)]*)\)/);
  if (!match || match.index === undefined) return [s];
  const before = s.slice(0, match.index);
  const after = s.slice(match.index + match[0].length);
  const withInner = `${before}${match[0].startsWith(' ') ? ' ' : ''}${match[1]}${after}`.replace(/\s+/g, ' ').trim();
  const withoutInner = `${before}${after}`.replace(/\s+/g, ' ').trim();
  return [withInner, withoutInner];
}

// A "/" is always inside a single word position ("tocar/sentir frío",
// "asiento/fila de un teatro"): in the space-tokenized form, the token that
// contains the "/" is replaced; the other words stay unchanged.
function expandSlashes(s: string): string[] {
  const tokens = s.split(' ');
  const slashAt = tokens.reduce<number[]>((acc, tok, i) => (tok.includes('/') ? [...acc, i] : acc), []);
  if (slashAt.length === 0) return [s];
  let variants: string[][] = [tokens];
  for (const idx of slashAt) {
    const options = tokens[idx].split('/');
    variants = variants.flatMap((variant) =>
      options.map((opt) => {
        const copy = [...variant];
        copy[idx] = opt;
        return copy;
      })
    );
  }
  return variants.map((v) => v.join(' '));
}

// the " / " (space-slash-space) separator splits whole
// alternatives ("el carro / el coche / el auto"); the space-free
// "a/b" stays as the within-word-position split above, as it was.
export function pcicAlternatives(answer: string): string[] {
  const withParens = answer.split(' / ').flatMap(expandParens);
  const all = withParens.flatMap(expandSlashes).map((v) => v.trim());
  return Array.from(new Set(all));
}

export interface PcicGrade {
  match: 'exact' | 'near' | 'wrong';
  best: string;
  // true only when the difference is EXCLUSIVELY an accent and
  // strict accents is OFF (otherwise this case is 'wrong'). The UI uses this
  // to show the "Missing accent, counted as correct" line.
  accentOnly?: boolean;
  // Hungarian sentences only (opt-in): accepted because it matches a curated alternative word order, not the stored
  // one; `best` stays the stored sentence so the UI can show the usual order.
  altOrder?: boolean;
  // Hungarian sentences only (opt-in): wrong, but the same words as the stored sentence in an order that is not on
  // the list; the UI invites a report, since the order may be fine too.
  sameWords?: boolean;
}

// A word-final ending/letter difference (the last 2 characters differ) is not a "typo".
function isWordFinalDiff(a: string, b: string): boolean {
  return a.slice(-2) !== b.slice(-2);
}

// If the two forms are equal after stripping accents, the difference is purely
// an accent error; this stays near even when it falls on the end of the word.
function isAccentOnlyDiff(a: string, b: string): boolean {
  return a !== b && foldAccents(a) === foldAccents(b);
}

// `target` (formerly `es`) is the correct form in the TARGET
// language, in either direction; the normalization (accents, case, "/" and
// parenthesis alternatives) is language-independent and works for English too.
//
// `lang` is the language of `target`. Hungarian follows the Settings switch like the other languages; with the
// switch on, accents are graded because they are phonemic (kor/kór, öt/őt). The Spanish ¿ ¡ marks
// are not Hungarian punctuation. German also writes ß as ss and an umlaut as its vowel plus e (Straße /
// Strasse, schön / schoen); while accents are forgiven either spelling is right, with strict accents on the ß
// and the umlaut are the spelling being graded. Other languages keep their behaviour.
export function gradePcicAnswer(typed: string, target: string, strictAccents = false, lang?: string): PcicGrade {
  if (lang !== 'hu') return gradePcicReading(typed, target, strictAccents, lang, 'plain');
  // Hungarian: the best of the three readings; exact > near+accentOnly > near > wrong.
  const rank = (g: PcicGrade) => (g.match === 'exact' ? 3 : g.match === 'near' ? (g.accentOnly ? 2 : 1) : 0);
  let best = gradePcicReading(typed, target, strictAccents, lang, 'plain');
  for (const reading of ['joined', 'spaced'] as const) {
    const g = gradePcicReading(typed, target, strictAccents, lang, reading);
    if (rank(g) > rank(best)) best = g;
  }
  return best;
}

function gradePcicReading(typed: string, target: string, strictAccents: boolean, lang: string | undefined, reading: HuReading): PcicGrade {
  const hu = lang === 'hu';
  const norm = hu ? (s: string) => normalizeHu(s, reading) : normalize;
  const alternatives = pcicAlternatives(target);
  const typedNorm = stripTrailingPunct(norm(typed));

  for (const alt of alternatives) {
    if (stripTrailingPunct(norm(alt)) === typedNorm) {
      return { match: 'exact', best: alt };
    }
  }

  // German: an Austrian/Swiss word is right for the standard one; the reveal keeps the standard word.
  if (lang === 'de') {
    const typedForms = strictAccents ? [typedNorm] : germanReadings(typedNorm);
    for (const alt of alternatives) {
      for (const regional of germanRegionalVariants(alt)) {
        const regionalNorm = stripTrailingPunct(norm(regional));
        const forms = strictAccents ? [regionalNorm] : germanReadings(regionalNorm);
        if (typedForms.some((r) => forms.includes(r))) return { match: 'exact', best: alt };
      }
    }
  }

  if (lang === 'de' && !strictAccents) {
    const typedReadings = germanReadings(typedNorm);
    for (const alt of alternatives) {
      const altReadings = germanReadings(stripTrailingPunct(norm(alt)));
      if (typedReadings.some((reading) => altReadings.includes(reading))) return { match: 'exact', best: alt };
    }
  }

  // A missing apostrophe is right ("dont" for "don't"), the way grammar answers already are.
  const noApostrophe = (s: string) => s.replace(/[’‘ʼ´`′']/g, '');
  for (const alt of alternatives) {
    const altNorm = stripTrailingPunct(norm(alt));
    if (noApostrophe(altNorm) === noApostrophe(typedNorm)) return { match: 'exact', best: alt };
  }

  // With accents not counting, any number of missing accents is right (koszonom / köszönöm, ultimo ano / último año).
  if (!strictAccents) {
    for (const alt of alternatives) {
      const altNorm = stripTrailingPunct(norm(alt));
      if (altNorm !== typedNorm && foldAccents(altNorm) === foldAccents(typedNorm)) {
        return { match: 'near', best: alt, accentOnly: true };
      }
    }
  }

  const mexican = lang === 'es' && typedNorm === '' ? alternatives.filter((alt) => !isSpainOnly(alt)) : [];
  const pool = mexican.length > 0 ? mexican : alternatives;
  let best = pool[0];
  let bestNorm = stripTrailingPunct(norm(best));
  let bestDist = Infinity;
  for (const alt of pool) {
    const altNorm = stripTrailingPunct(norm(alt));
    const dist = levenshtein(typedNorm, altNorm);
    if (dist < bestDist) {
      bestDist = dist;
      best = alt;
      bestNorm = altNorm;
    }
  }

  if (bestDist <= 1) {
    if (isAccentOnlyDiff(typedNorm, bestNorm)) {
      // The strict-accents switch in Settings decides.
      // OFF: an accent-only difference counts as 100%. ON: a real error, like any
      // other letter difference.
      return strictAccents ? { match: 'wrong', best } : { match: 'near', best, accentOnly: true };
    }
    if (isWordFinalDiff(typedNorm, bestNorm)) return { match: 'wrong', best };
    return { match: 'near', best };
  }

  return { match: 'wrong', best };
}

// A word with several accepted forms ("el interruptor / el apagador") showed whichever one was nearest to what was
// typed, so the revealed form flipped between attempts. For a wrong answer the shown form is now fixed: the one the
// example sentence uses first (else the first listed). A right or near answer keeps the form the learner aimed at.
export function preferExampleForm(grade: PcicGrade, answer: string, example?: string): PcicGrade {
  if (grade.match !== 'wrong') return grade;
  const all = pcicAlternatives(answer);
  if (all.length < 2) return grade;
  const mexican = all.filter((alt) => !isSpainOnly(alt));
  const alternatives = mexican.length > 0 ? mexican : all;
  const hay = ` ${foldAccents(normalize(example ?? ''))} `;
  let best = alternatives[0];
  let bestAt = Infinity;
  for (const alt of alternatives) {
    const at = hay.indexOf(` ${foldAccents(normalize(alt))} `);
    if (at >= 0 && at < bestAt) {
      bestAt = at;
      best = alt;
    }
  }
  return { ...grade, best };
}

// The docked "Next" button applies this automatically, and
// it also gives the pre-selected (isPre) suggestion of the manual Knew it / Didn't know it buttons.
// Rule: a 100% correct answer (exact, or accent-only near with strict accents OFF)
// -> Knew it; anything else (wrong or empty) -> Didn't know it.
export function suggestedGrade(grade: PcicGrade): Sm2Grade {
  if (grade.match === 'exact') return 'good';
  if (grade.match === 'near' && grade.accentOnly) return 'good';
  return 'again';
}

/** True when the typed answer has at least 2 more words than the asked word (a whole sentence typed for a word card). */
export function typedSentenceForWord(typed: string, best: string): boolean {
  const count = (x: string) => x.trim().split(/\s+/).filter(Boolean).length;
  return count(typed) >= count(best) + 2;
}

// The subject pronoun may be dropped in a Spanish sentence
// ("Como en casa." is fine instead of "Yo como en casa."). Only the FIRST word counts, and
// accents must be exact: "él" is a pronoun, "el" an article; "tú" is a pronoun, "tu" a possessive.
const SUBJECT_PRONOUNS = new Set([
  'yo', 'tú', 'él', 'ella', 'usted', 'nosotros', 'nosotras', 'vosotros', 'vosotras', 'ellos', 'ellas', 'ustedes',
]);

/** The sentence without its leading subject pronoun, or null if it does not start with a pronoun. */
export function withoutLeadingSubjectPronoun(sentence: string): string | null {
  const match = sentence.trim().match(/^[¿¡"']*([^\s,]+)[,]?\s+(\S[\s\S]*)$/);
  if (!match) return null;
  if (!SUBJECT_PRONOUNS.has(match[1].toLowerCase())) return null;
  return match[2].trim();
}

const GRADE_RANK: Record<PcicGrade['match'], number> = { exact: 2, near: 1, wrong: 0 };

// Same ranking as the Hungarian branch of gradePcicAnswer: exact > near+accentOnly > near > wrong.
const huRank = (g: PcicGrade) => (g.match === 'exact' ? 3 : g.match === 'near' ? (g.accentOnly ? 2 : 1) : 0);

// Sentence punctuation never matters for the order check (local regex: sentenceCards would make an import cycle).
const stripPunct = (s: string) => s.replace(/[.!?¡¿,;:]/g, ' ').replace(/\s+/g, ' ').trim();

// Hungarian only, opt-in: a curated other word order of the stored sentence is accepted (flagged `altOrder`); the same
// words in an unlisted order stay wrong but are flagged `sameWords`.
function gradeHuAltOrders(typed: string, target: string, strictAccents: boolean, full: PcicGrade): PcicGrade {
  if (suggestedGrade(full) === 'good') return full;
  let best: PcicGrade | null = null;
  for (const alt of huAltOrders(target)) {
    const g = gradePcicAnswer(stripPunct(typed), stripPunct(alt), strictAccents, 'hu');
    if (!best || huRank(g) > huRank(best)) best = g;
  }
  // Only a good match counts: a typo in another order would show the "correct" note next to a diff against the
  // stored order, so it is graded as today (against the stored sentence).
  if (best && suggestedGrade(best) === 'good') return { ...best, best: target, altOrder: true };
  if (sameWordsHu(typed, target)) return { ...full, sameWords: true };
  return full;
}

/**
 * Sentence grading: grades like a word card (gradePcicAnswer), but an answer
 * without the pronoun is also accepted when the correct sentence starts with a
 * pronoun. The better grade counts; `best` is the correct form shown (the full
 * sentence stays).
 */
export function gradeSentenceAnswer(
  typed: string,
  target: string,
  strictAccents = false,
  lang?: string,
  opts?: { altOrders?: boolean }
): PcicGrade {
  const full = gradePcicAnswer(typed, target, strictAccents, lang);
  if (lang === 'hu' && opts?.altOrders) return gradeHuAltOrders(typed, target, strictAccents, full);
  // The dropped subject pronoun is a Spanish rule (Hungarian has its own pro-drop; not modelled here; German drops none).
  const short = lang === 'hu' || lang === 'de' ? null : withoutLeadingSubjectPronoun(target);
  if (!short) return full;
  const alt = gradePcicAnswer(typed, short, strictAccents, lang);
  return GRADE_RANK[alt.match] > GRADE_RANK[full.match] ? { ...alt, best: target } : full;
}
