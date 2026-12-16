// Derived Hungarian forms (2026-12-14): what the stem walk of lib/huForms.ts does not give, each rule one small function. They run only
// when the plain walk found nothing (`huRecognises`), and every one still ends in a stem key of a learned word. The walk's own helpers
// are handed over once by `bindHelpers` (lib/huForms.ts), so this file needs no import from it at run time.
import type { Harmony } from '@/lib/huForms';

interface Helpers {
  verbSuffixes: (stem: string, h: Harmony, type: 'n' | 'i') => ReadonlySet<string>;
  VERB_ENDINGS: Record<Harmony, { cond: string[]; imp: string[]; impDef: string[] }>;
  HARMONIES: Harmony[];
  VERB_TYPES: ('n' | 'i')[];
  withoutPreverb: (word: string) => string[];
  nounKnown: (token: string, known: ReadonlySet<string>) => boolean;
  verbKnown: (token: string, known: ReadonlySet<string>) => boolean;
}

let H!: Helpers;
export function bindHelpers(helpers: Helpers): void {
  H = helpers;
}

/** The -ható/-hető participle with its plural/accusative (olvasható, hallhatók), after the -hat/-het was cut: ó/ő, ók/ők, ót/őt. */
export function modalParticiple(h: Harmony, rest: string): boolean {
  return rest === (h === 'b' ? 'ó' : 'ő') || rest === (h === 'b' ? 'ók' : 'ők') || rest === (h === 'b' ? 'ót' : 'őt');
}

/** The -andó/-endő participle of necessity (olvasandó, fizetendő) with its plural/accusative; `suffix` follows the verb stem. */
export function participleTail(h: Harmony, suffix: string): boolean {
  const base = h === 'b' ? 'andó' : 'endő';
  return suffix === base || suffix === `${base.slice(0, -1)}${h === 'b' ? 'ók' : 'ők'}` || suffix === `${base.slice(0, -1)}${h === 'b' ? 'ót' : 'őt'}`;
}

/** The harmonies under which `stem` is a known verb stem (a preverb in front is fine), any type. */
function verbStemHarmonies(stem: string, known: ReadonlySet<string>): Harmony[] {
  const out: Harmony[] = [];
  for (const base of H.withoutPreverb(stem)) {
    for (const type of H.VERB_TYPES) for (const h of H.HARMONIES) if (known.has(`#V${type}${h}:${base}`) && !out.includes(h)) out.push(h);
  }
  return out;
}

// The irregular verbs' other stems: the potential (menni: meh-et, jönni: jöh-et), the participle (aludni: alv-ó) and the past (vinni: vitt-).
// [stem, family, ending kind]: 'm' = -hat/-het follows, 'p' = -ó/-ő participle follows, 't' = the past -t- is part of the stem.
const IRREGULAR_STEMS: [string, string, 'm' | 'p' | 't'][] = [
  ['meh', 'menni', 'm'], ['jöh', 'jönni', 'm'], ['eh', 'enni', 'm'], ['ih', 'inni', 'm'], ['veh', 'venni', 'm'], ['teh', 'tenni', 'm'],
  ['vih', 'vinni', 'm'], ['hih', 'hinni', 'm'], ['alh', 'aludni', 'm'], ['leh', 'lenni', 'm'],
  ['ev', 'enni', 'p'], ['iv', 'inni', 'p'], ['alv', 'aludni', 'p'], ['vit', 'vinni', 't'],
];
const BACK_STEMS: ReadonlySet<string> = new Set(['alh', 'alv', 'vit']);

function irregularStemForm(word: string, known: ReadonlySet<string>): boolean {
  for (const [stem, family, kind] of IRREGULAR_STEMS) {
    if (!word.startsWith(stem) || !known.has(`#F:${family}`)) continue;
    const rest = word.slice(stem.length);
    const h: Harmony = BACK_STEMS.has(stem) ? 'b' : 'f';
    if (kind === 'p' && (rest === 'ó' || rest === 'ő' || rest === 'ók' || rest === 'ők')) return true;
    if (kind === 't' && ['telek', 'talak', 'tem', 'tél', 'te', 'tünk', 'tetek', 'tek', 'tam', 'tál', 'tunk', 'tatok', 'tak', 'ta', 'ték', 'tük', 'tuk', 'tátok', 'tétek'].includes(rest)) return true;
    if (kind === 'm') {
      const modal = h === 'b' ? 'hat' : 'het';
      if (!rest.startsWith(modal.slice(1))) continue;
      const tail = rest.slice(modal.length - 1);
      if (H.verbSuffixes(modal, h, 'n').has(tail) || modalParticiple(h, tail)) return true;
    }
  }
  return false;
}

const NUMERAL_TENS = ['tizen', 'huszon', 'harminc', 'negyven', 'ötven', 'hatvan', 'hetven', 'nyolcvan', 'kilencven'];

/** A compound numeral (tizenkét, harmincegy) whose last part is a known numeral. */
function compoundNumeral(token: string, known: ReadonlySet<string>): boolean {
  for (const tens of NUMERAL_TENS) {
    if (token.startsWith(tens) && token.length > tens.length) {
      const unit = token.slice(tens.length);
      if (known.has(unit) || H.nounKnown(unit, known)) return true;
    }
  }
  return false;
}

// Question and indefinite pronouns: the case forms of ki (who) and mi (what), and the words made with a prefix (aki, valaki, senki ...).
const KI_CASES = ['t', 'nek', 'vel', 'ben', 'ből', 're', 'ről', 'hez', 'től', 'nél', 'ért', 'ig', 'vé', 'k', 'ket', 'knek'];
const MI_CASES = KI_CASES;
const PRONOUN_PREFIXES = ['', 'a', 'vala', 'sen', 'sem', 'bár', 'akár', 'minden', 'se'];
const QUESTION_ADVERBS = ['hol', 'hova', 'hová', 'honnan', 'hogyan', 'mikor', 'miért', 'mennyi', 'milyen', 'melyik'];

function pronounForm(token: string, known: ReadonlySet<string>): boolean {
  for (const prefix of PRONOUN_PREFIXES) {
    if (!token.startsWith(prefix)) continue;
    const rest = token.slice(prefix.length);
    for (const [word, cases] of [['ki', KI_CASES], ['mi', MI_CASES]] as const) {
      if (rest.startsWith(word) && cases.includes(rest.slice(word.length)) && known.has(prefix + word)) return true;
    }
    // ahol, valahova, sehonnan, mindenhonnan: the prefix + a question adverb of the deck
    if (QUESTION_ADVERBS.includes(rest) && known.has(rest)) return true;
  }
  return false;
}

export function derivedForm(token: string, known: ReadonlySet<string>): boolean {
  // the question clitic: megkaptame, jövünke, vane
  if (token.length >= 4 && token.endsWith('e') && !/(?:ott|ett|ött)e$/.test(token)) {
    const base = token.slice(0, -1);
    if (known.has(base) || H.verbKnown(base, known) || irregularStemForm(base, known)) return true;
  }
  // the possessive "the one of": tanáré, barátomé, szomszédoké, kutyáé (the noun's own form + é)
  if (token.length >= 4 && token.endsWith('é')) {
    const base = token.slice(0, -1);
    const knownNoun = (w: string) => known.has(w) || H.nounKnown(w, known);
    if (knownNoun(base) || (base.endsWith('á') && knownNoun(`${base.slice(0, -1)}a`)) || (base.endsWith('é') && knownNoun(`${base.slice(0, -1)}e`))) return true;
  }
  // the causative: -at/-et/-tat/-tet (vágat, hozatunk, építtet, megcsináltattuk), then the endings of an ordinary verb
  for (const ending of ['tat', 'tet', 'at', 'et']) {
    const h: Harmony = ending.endsWith('at') ? 'b' : 'f';
    for (let at = token.indexOf(ending, 2); at >= 2; at = token.indexOf(ending, at + 1)) {
      const rest = token.slice(at + ending.length);
      if (!H.verbSuffixes(ending, h, 'n').has(rest) && !(rest === (h === 'b' ? 'talak' : 'telek'))) continue;
      const stem = token.slice(0, at);
      // after a vowel + t the ending is -tat/-tet (láttat), never -at/-et
      if (!ending.startsWith('t') && stem.endsWith('t')) continue;
      if (verbStemHarmonies(stem, known).length > 0) return true;
    }
  }
  // "as": the noun's own form + ként (turistaként, kollégaként: no lengthened a/e here)
  if (token.endsWith('ként') && token.length >= 7) {
    const base = token.slice(0, -4);
    if (known.has(base) || H.nounKnown(base, known)) return true;
  }
  // the adverbial participle: írva, megcsinálva, mondván
  for (const [ending, h] of [['va', 'b'], ['ve', 'f'], ['ván', 'b'], ['vén', 'f']] as const) {
    if (!token.endsWith(ending) || token.length < ending.length + 2) continue;
    const harmonies = verbStemHarmonies(token.slice(0, -ending.length), known);
    if (harmonies.some((x) => (h === 'b' ? x === 'b' : x !== 'b'))) return true;
  }
  // the frequentative: olvasgat, nézeget, iszogat, sétálgatunk
  for (let i = 3; i <= token.length - 3; i++) {
    const ending = token.slice(i, i + 3);
    if (ending !== 'gat' && ending !== 'get') continue;
    const stem = token.slice(0, i);
    const rest = token.slice(i + 3);
    const h: Harmony = ending === 'gat' ? 'b' : 'f';
    if (!H.verbSuffixes(ending, h, 'n').has(rest)) continue;
    const fits = (x: Harmony) => (h === 'b' ? x === 'b' : x !== 'b');
    if (verbStemHarmonies(stem, known).some(fits)) return true;
    if (/[oeö]$/.test(stem) && verbStemHarmonies(stem.slice(0, -1), known).some(fits)) return true;
  }
  // a stem that takes a linking vowel before sz and the conditional (kezdesz, mondasz, segítenék)
  for (let i = token.length - 2; i >= 2 && token.length - i <= 8; i--) {
    const stem = token.slice(0, i);
    const rest = token.slice(i);
    for (const h of verbStemHarmonies(stem, known)) {
      const link = h === 'b' ? ['a'] : h === 'f' ? ['e'] : ['ö', 'e'];
      for (const l of link) {
        if (!rest.startsWith(l)) continue;
        const tail = rest.slice(1);
        if (tail === 'sz' || H.VERB_ENDINGS[h].cond.includes(tail)) return true;
      }
    }
  }
  // the imperative of a t-stem: siet -> siess, siessen, siessetek
  for (let k = token.indexOf('ss'); k >= 2; k = token.indexOf('ss', k + 1)) {
    const stem = `${token.slice(0, k)}t`;
    const rest = token.slice(k + 2);
    for (const h of verbStemHarmonies(stem, known)) {
      if (rest === '' || H.VERB_ENDINGS[h].imp.some((e) => e.slice(1) === rest) || H.VERB_ENDINGS[h].impDef.some((e) => e.slice(1) === rest)) return true;
    }
  }
  // the past + the 1st person acting on a 2nd person: tudtalak, felhívtalak, meglátogattalak
  for (const ending of ['talak', 'telek']) {
    if (token.endsWith(ending) && verbStemHarmonies(token.slice(0, -ending.length), known).some((x) => (ending === 'talak') === (x === 'b'))) return true;
  }
  for (const word of H.withoutPreverb(token)) if (irregularStemForm(word, known)) return true;
  if (pronounForm(token, known)) return true;
  // numerals: tizenkét, harmincegy, and the -szor/-szer/-ször, -kor of numerals (háromszor, tizenegykor)
  if (compoundNumeral(token, known)) return true;
  for (const ending of ['szor', 'szer', 'ször', 'kor']) {
    if (!token.endsWith(ending)) continue;
    const num = token.slice(0, -ending.length);
    if (known.has(num) || compoundNumeral(num, known) || H.nounKnown(num, known)) return true;
  }
  return false;
}
