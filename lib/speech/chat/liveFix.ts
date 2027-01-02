// The small green line above the field of María's chat (Kálmán 2027-01-02): while typing, a word that is no Spanish word gets its right form
// ("tieno → tengo"). Worked out on the phone, no AI. It speaks only when it is sure: a false hint teaches a mistake. So never for a missing
// accent, a name, a word it may simply not know, an English word, or when two words could have been meant. Pure.

import { getOpenWords } from '@/data/openWords';
import { CORPUS_NAMES } from '@/lib/corpusNames';
import { encliticBases, subjuntivoImperfecto, vosotrosPresente } from '@/lib/esForms';
import { gerundForms } from '@/lib/esGerunds';
import { esFeminine, esPlural } from '@/lib/esInflect';
import { irregularForms } from '@/lib/esIrregularForms';
import { participleForms } from '@/lib/esParticiples';
import { conjugate, TENSES } from '@/lib/games/conjugate';
import { REAL_FORMS, REAL_VERBS, REAL_WORDS } from '@/lib/speech/chat/realWords';

export interface LiveFix {
  wrong: string;
  right: string;
}

export interface FixWords {
  /** Every form known to be right. */
  known: ReadonlySet<string>;
  /** The same without accents, and the English words: never corrected. */
  quiet: ReadonlySet<string>;
  /** How usual a form is: the level of its card (A1 is 0), one more for a made form. */
  rank: ReadonlyMap<string, number>;
  /** Every three letters in a row in the known words, the edges of a word included. */
  threes: ReadonlySet<string>;
  /** A verb form made by the regular rule where the verb goes its own way, and the right one. */
  wrongForms: ReadonlyMap<string, string>;
}

const WORD = /[\p{L}\p{M}]+/gu;
const ARTICLE = /^(el|la|los|las|un|una|unos|unas)\s+/;
const LEVELS = ['A1', 'A2', 'B1', 'B2', 'C1'];
/** A slip is put right only to a word this usual, and only when every other word it could be is rarer: by one for a first word, else by two. */
const USUAL = 2;
const MIN_LETTERS = 5;
const MIN_FORM = 4;
const LONG = 7;
const LETTERS = 'abcdefghijklmnopqrstuvwxyzáéíóúñü';
/** Forms made freely ("casita" is no slip of "camita") and those of vosotros, which this app does not teach: not judged. */
const NOT_JUDGED = /(?:[ií]t|ill|[ií]sim|az|ot)[oa]s?$|mente$|[aáeéií]is$|[aei]d(?:l[oae]s?|nos|me)$|[aeí]os$|[aei]res$|remos$/;
const PLAIN: Record<string, string> = { á: 'a', é: 'e', í: 'i', ó: 'o', ú: 'u', ü: 'u', ñ: 'n' };
const plain = (word: string): string => word.replace(/[áéíóúüñ]/g, (c) => PLAIN[c]);

const PRESENT = { ar: ['o', 'as', 'a', 'amos', 'an'], er: ['o', 'es', 'e', 'emos', 'en'], ir: ['o', 'es', 'e', 'imos', 'en'] };
const PAST = { ar: ['é', 'aste', 'ó', 'amos', 'aron'], er: ['í', 'iste', 'ió', 'imos', 'ieron'], ir: ['í', 'iste', 'ió', 'imos', 'ieron'] };
const FUTURE = ['é', 'ás', 'á', 'emos', 'án'];

/** The five persons of a tense, yo to ellos. The irregular list comes first: it knows vistió, the games' table says "vestió". */
function persons(infinitive: string, tense: (typeof TENSES)[number]): string[] {
  const own = irregularForms(infinitive, tense);
  return own.length > 0 ? own : (conjugate(infinitive, tense)?.map((f) => f.form.toLowerCase()) ?? []);
}

function verbForms(infinitive: string): string[] {
  const they = persons(infinitive, 'indefinido')[4];
  return [
    ...TENSES.flatMap((tense) => persons(infinitive, tense)),
    ...(they ? subjuntivoImperfecto(they) : []),
    ...participleForms(infinitive),
    ...gerundForms(infinitive, they),
  ];
}

/** The other one of a pair (enfermera, enfermero): mostly a real word, and never a slip. */
function otherGender(word: string): string[] {
  if (word.endsWith('a')) return [`${word.slice(0, -1)}o`, word.slice(0, -1)];
  return [word.endsWith('o') ? `${word.slice(0, -1)}a` : `${word}a`];
}

/** The forms a learner makes by the regular rule, each with the right one. */
function slipsOfRule(infinitive: string): [string, string][] {
  const ending = infinitive.slice(-2).replace('í', 'i') as 'ar' | 'er' | 'ir';
  const stem = infinitive.slice(0, -2);
  const out: [string, string][] = [];
  const pair = (wrong: string[], right: string[]) => {
    if (right.length >= 5) wrong.forEach((w, i) => out.push([w, right[i]]));
  };
  const present = persons(infinitive, 'presente');
  pair(PRESENT[ending].map((e) => stem + e), present);
  // the changed stem of "tienes" in the other persons: tieno, tienemos
  if (present.length >= 5 && present[1].endsWith(PRESENT[ending][1])) pair(PRESENT[ending].map((e) => present[1].slice(0, -2) + e), present);
  const past = persons(infinitive, 'indefinido');
  pair(PAST[ending].map((e) => stem + e), past);
  // the stem of "tuve" with the regular endings: tuví, tuvió, dijieron
  if (past.length >= 5 && past[0].endsWith('e')) pair(PAST.er.map((e) => past[0].slice(0, -1) + e), past);
  const future = persons(infinitive, 'futuro');
  if (future.length === 5) pair(FUTURE.map((e) => infinitive + e), future);
  const [participle] = participleForms(infinitive);
  if (participle) out.push([`${stem}${ending === 'ar' ? 'ado' : 'ido'}`, participle]);
  return out;
}

/** The word lists, a little at a time (lib/inSlices.ts): about 4700 cards. */
export function* buildFixWords(): Generator<void, FixWords> {
  const known = new Set<string>([...CORPUS_NAMES.es].map((name) => name.toLowerCase()));
  const rank = new Map<string, number>();
  const quiet = new Set<string>();
  const verbs: string[] = [];
  for (const [i, card] of getOpenWords().entries()) {
    const level = LEVELS.indexOf(card.level);
    const add = (form: string | null | undefined, at = level + 1) => {
      if (!form) return;
      known.add(form);
      quiet.add(plain(form));
      if (at < (rank.get(form) ?? Infinity)) rank.set(form, at);
    };
    for (const text of [card.es, card.sentence_es]) for (const word of text.toLowerCase().match(WORD) ?? []) add(word, text === card.es ? level : LEVELS.length);
    for (const text of [card.en, card.sentence_en]) for (const word of text.toLowerCase().match(WORD) ?? []) quiet.add(word);
    for (const alt of card.es.toLowerCase().split(' / ')) {
      const word = alt.trim().replace(ARTICLE, '');
      if (card.openPos === 'verb') {
        const verb = word.replace(/([aeií]r)se$/, '$1');
        if (!/^[\p{L}]+[aeií]r$/u.test(verb)) continue;
        verbs.push(verb);
        add(verb); // quejarse is the card, "quejarme" is made of quejar
        for (const form of verbForms(verb)) add(form);
        for (const form of vosotrosPresente(verb)) add(form, LEVELS.length);
      } else if (!word.includes(' ')) {
        add(esPlural(word));
        const feminine = card.openPos === 'adj' ? esFeminine(word) : null;
        add(feminine);
        if (feminine) add(esPlural(feminine));
        if (card.openPos === 'noun') for (const one of otherGender(word)) for (const form of [one, esPlural(one)]) if (form) quiet.add(plain(form));
      }
    }
    if (i % 20 === 0) yield;
  }
  const real = (form: string | null) => {
    if (form) quiet.add(form).add(plain(form));
  };
  for (const verb of REAL_VERBS) [verb, ...verbForms(verb)].forEach(real);
  for (const word of REAL_WORDS) for (const one of [word, ...otherGender(word)]) [one, esPlural(one)].forEach(real);
  REAL_FORMS.forEach(real);
  yield;
  const wrongForms = new Map<string, string>();
  const unsure = new Set<string>();
  for (const [i, verb] of [...new Set(verbs)].entries()) {
    for (const [wrong, right] of slipsOfRule(verb)) {
      if (wrong.length < MIN_FORM || plain(wrong) === plain(right)) continue;
      // many type without accents: hacio. With its accent a form is wrong even beside a real word (poní, poni)
      for (const typed of new Set([wrong, plain(wrong)])) {
        if (known.has(typed) || quiet.has(typed)) continue;
        if (wrongForms.has(typed) && wrongForms.get(typed) !== right) unsure.add(typed);
        wrongForms.set(typed, right);
      }
    }
    if (i % 20 === 0) yield;
  }
  for (const wrong of unsure) wrongForms.delete(wrong);
  const three = new Set<string>();
  let n = 0;
  for (const word of known) {
    for (const t of threes(word)) three.add(t);
    if (++n % 200 === 0) yield;
  }
  return { known, quiet, rank, wrongForms, threes: three };
}

// Sounds with more than one way to write them, either way round.
const SAME_SOUND: readonly [string, string][] = [['b', 'v'], ['s', 'z'], ['s', 'c'], ['z', 'c'], ['g', 'j'], ['k', 'c'], ['k', 'qu'], ['qu', 'c'], ['ll', 'y'], ['i', 'y'], ['ñ', 'ny'], ['ñ', 'ni'], ['f', 'ph'], ['h', '']];

/** What the slip may have been: two letters in the wrong order, a letter typed twice, a sound written in the other way. */
function slipTargets(word: string): string[] {
  const out: string[] = [];
  for (let i = 0; i <= word.length; i++) {
    const before = word.slice(0, i);
    const after = word.slice(i);
    if (after.length > 1) out.push(after[0] === after[1] ? before + after.slice(1) : before + after[1] + after[0] + after.slice(2));
    for (const [one, other] of SAME_SOUND) {
      if (after.startsWith(one)) out.push(before + other + after.slice(one.length));
      if (other ? after.startsWith(other) : i === 0) out.push(before + one + after.slice(other.length));
    }
  }
  return out;
}

const sameConsonants = (a: string, b: string): boolean => plain(a).replace(/[aeiou]/g, '') === plain(b).replace(/[aeiou]/g, '');

/** Any word a single letter away. */
function oneLetterAway(word: string): string[] {
  const out: string[] = [];
  for (let i = 0; i <= word.length; i++) {
    const before = word.slice(0, i);
    const after = word.slice(i);
    if (after) out.push(before + after.slice(1));
    for (const letter of LETTERS) {
      out.push(before + letter + after);
      if (after) out.push(before + letter + after.slice(1));
    }
  }
  return out;
}

const threes = (word: string): string[] => Array.from({ length: word.length }, (_, i) => ` ${word} `.slice(i, i + 3));

/** The one usual word that was meant; null when there is none or more. */
function meantWord(word: string, words: FixWords): string | null {
  const pick = (ones: string[], usual = USUAL): string | null => {
    const at = (one: string) => words.rank.get(one) ?? Infinity;
    const [best, next] = [...new Set(ones)].filter((one) => words.known.has(one)).sort((a, b) => at(a) - at(b));
    return best && at(best) <= usual && (!next || at(next) - at(best) >= (at(best) === 0 ? 1 : 2)) ? best : null;
  };
  const sound = pick(slipTargets(word));
  if (sound) return sound;
  const away = oneLetterAway(word);
  // A word this list does not have may still be a real one ("bolso", "respecto"). So any other letter counts as a slip only when no Spanish
  // word has such letters next to each other ("trabjo"), or inside a long word for one of the first words ("ofecina", "bibloteca").
  if (threes(word).some((three) => !words.threes.has(three))) return pick(away);
  const least = (one: string) => (one.length > word.length ? LONG - 1 : LONG);
  return word.length >= LONG - 1 ? pick(away.filter((one) => word.length >= least(one) && one.length >= word.length && one.slice(-2) === word.slice(-2) && sameConsonants(one, word)), 1) : null;
}

function fixOf(token: string, starts: boolean, unfinished: boolean, words: FixWords): string | null {
  const word = token.toLowerCase();
  const capital = token !== word;
  // a name; the first word has its capital from the keyboard
  if (capital && !starts) return null;
  if (words.known.has(word)) return null;
  const form = words.wrongForms.get(word);
  if (form) return form;
  if (words.quiet.has(plain(word))) return null;
  if (capital || word.length < MIN_LETTERS || NOT_JUDGED.test(word)) return null;
  if (encliticBases(word).some((base) => words.quiet.has(plain(base)))) return null;
  const meant = meantWord(word, words);
  // still being typed: "escuel"
  return meant && !(unfinished && meant.startsWith(word)) ? meant : null;
}

/** The last word of the text that is surely wrong, or null. `paused`: the learner stopped typing, so the word at the end counts too. */
export function liveFix(text: string, words: FixWords, paused: boolean): LiveFix | null {
  const tokens = [...text.normalize('NFC').matchAll(WORD)];
  const unknown = tokens.filter((m) => !words.known.has(m[0].toLowerCase()) && !words.quiet.has(plain(m[0].toLowerCase()))).length;
  // a message in another language
  if (tokens.length > 2 && unknown > tokens.length / 2) return null;
  for (const m of tokens.reverse()) {
    const end = m.index + m[0].length;
    const last = end === text.length;
    if (last && !paused) continue;
    const right = fixOf(m[0], /(?:^|[.!?¡¿\n])\s*$/.test(text.slice(0, m.index)), last, words);
    if (right) return { wrong: m[0].toLowerCase(), right };
  }
  return null;
}
