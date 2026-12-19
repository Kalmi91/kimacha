// Are the Spanish A2 lessons true? (data/grammar/practice/es/*.json)
//   1. The rules: every form a rule shows, every ending list and every "only …" claim is measured against an independent
//      Spanish reference (test-utils/esReference.ts, the RAE's models), not against the lesson's own tables.
//   2. The tables: every form is the reference's form, and every table round cell is a form of its table.
//   3. The words: every example sentence uses its word, marks a form, and the marked form is what the rule says
//      (the tense of its colour, the person of a command, the pronoun of a reflexive, por or para…).
// Not checked here, because no form shows them: what a tense or a word is used for (por/para meanings, saber or conocer,
// which tense a time word takes), and which country says what. Those stay with a human reader.
import * as fs from 'fs';
import * as path from 'path';
import { parseMarkup, plainMarkup, trailingFlags, type Letter } from '../a2Markup';
import { A2_TOPICS, type A2Lesson, type A2Table, type A2Word, type A2WordGroup } from '../a2Practice';
import type { PText } from '../lessonPractice';
import * as R from '@/test-utils/esReference';

// ---- the lessons --------------------------------------------------------------------------------------------------

const DIR = path.join(__dirname, '../../../data/grammar/practice/es');
type Lesson = A2Lesson & { format: 2; topic: string };
const FILES: Lesson[] = fs
  .readdirSync(DIR)
  .filter((f) => f.endsWith('.json'))
  .map((f) => JSON.parse(fs.readFileSync(path.join(DIR, f), 'utf8')) as Lesson);
const LESSONS = FILES.filter((l) => l.format === 2);
const lesson = (topic: string): Lesson => {
  const l = LESSONS.find((x) => x.topic === topic);
  if (!l) throw new Error(`no lesson ${topic}`);
  return l;
};
const LANGS = ['en', 'hu', 'de'] as const;
const en = (t: PText): string => t.en;
const ruleTexts = (l: Lesson): string[] => l.rules.flatMap((r) => r.points.map(en));
const words = (l: Lesson): { w: A2Word; g: A2WordGroup }[] => l.words.flatMap((g) => g.items.map((w) => ({ w, g })));
const diffSides = (l: Lesson): string[] => l.diff.flatMap((d) => [d.spain, d.latam]);
function tableForms(t: A2Table): string[] {
  if (t.verbs) return t.verbs.flatMap((v) => v.rows.map((r) => r.form));
  return (t.rows ?? []).flatMap((row) => row.flatMap((c) => ('form' in c ? [c.form] : [])));
}

// ---- words of a text, with the colour of each letter ---------------------------------------------------------------------

interface Seg {
  text: string;
  color?: Letter;
  stem?: boolean;
}
interface Tok {
  text: string;
  lower: string;
  i: number;
  segs: Seg[];
  colors: Set<Letter>;
}
const WORD_CHAR = /[\p{L}\p{N}\-ºª]/u;

function tokenize(markup: string): Tok[] {
  const chars: { ch: string; color?: Letter; stem?: boolean }[] = [];
  for (const s of parseMarkup(markup)) {
    if ('text' in s) for (const ch of s.text) chars.push({ ch, color: s.color, stem: s.stem });
    else chars.push({ ch: ' ' });
  }
  const out: Tok[] = [];
  let i = 0;
  while (i < chars.length) {
    if (!WORD_CHAR.test(chars[i].ch)) {
      i++;
      continue;
    }
    let j = i;
    while (j < chars.length && WORD_CHAR.test(chars[j].ch)) j++;
    const piece = chars.slice(i, j);
    const segs: Seg[] = [];
    for (const c of piece) {
      const last = segs[segs.length - 1];
      if (last && last.color === c.color && !!last.stem === !!c.stem) last.text += c.ch;
      else segs.push({ text: c.ch, ...(c.color ? { color: c.color } : null), ...(c.stem ? { stem: true } : null) });
    }
    const text = piece.map((c) => c.ch).join('');
    out.push({ text, lower: text.toLowerCase(), i: out.length, segs, colors: new Set(piece.flatMap((c) => (c.color ? [c.color] : []))) });
    i = j;
  }
  return out;
}

/** The coloured stretches of a text: the words of one {x …} with no uncoloured word between. */
function spans(toks: Tok[]): { color: Letter; toks: Tok[] }[] {
  const out: { color: Letter; toks: Tok[] }[] = [];
  for (const t of toks) {
    const c = [...t.colors].find((x) => x !== 's') ?? [...t.colors][0];
    if (!c) continue;
    const last = out[out.length - 1];
    if (last && last.color === c && last.toks[last.toks.length - 1].i === t.i - 1) last.toks.push(t);
    else out.push({ color: c, toks: [t] });
  }
  return out;
}

// ---- every form of the verbs the lessons use --------------------------------------------------------------------------

/** The verbs of the lessons beyond those in their tables. A form of a verb not listed here is reported where it must be marked or is coloured inside. */
const MORE_VERBS = [
  'aprobar', 'abrir', 'ayudar', 'bailar', 'beber', 'caminar', 'cambiar', 'cenar', 'cocinar', 'comprar', 'contestar',
  'correr', 'desayunar', 'ducharse', 'dormirse', 'encantar', 'escribirse', 'esperar', 'estudiar', 'faltar', 'importar',
  'interesar', 'irse', 'jugar', 'lavarse', 'leer', 'limpiar', 'llamar', 'llegar', 'llevar', 'llover', 'molestar', 'pasar',
  'preocuparse', 'probar', 'quedar', 'quedarse', 'quererse', 'recibir', 'sentarse', 'terminar', 'tocar', 'tomar', 'trabajar',
  'traer', 'verse', 'viajar', 'vivir', 'volver', 'ayudarse', 'levantarse', 'acostarse', 'vestirse', 'ponerse', 'contar', 'gritar',
  'buscar', 'conocer', 'encontrar', 'invitar',
];
const tableVerbs = LESSONS.flatMap((l) => l.tables.flatMap((t) => (t.verbs ?? []).map((v) => v.verb.split(' + ')[0])));
const VERBS = [...new Set([...R.IRREGULAR_VERBS, ...MORE_VERBS, ...tableVerbs.filter((v) => /(ar|er|ir|ír)(se)?$/.test(v))])];
const baseInf = (inf: string): string => (inf.endsWith('se') ? inf.slice(0, -2) : inf);

type Kind = R.FormInfo['tense'] | 'vos' | 'vosimp' | 'perfecto' | 'ir-a' | 'aux';
interface Info {
  inf: string;
  tense: Kind;
  person?: number;
  imp?: R.ImpPerson;
  /** Pronouns joined to the end (dímelo). */
  clitics?: string[];
}
const LEX = new Map<string, Info[]>();
const addLex = (form: string, info: Info) => {
  const k = form.toLowerCase();
  LEX.set(k, [...(LEX.get(k) ?? []), info]);
};
const CLITIC_SETS: string[][] = [
  ...R.CLITICS.map((c) => [c]),
  ...['me', 'te', 'se', 'nos', 'os'].flatMap((a) => ['lo', 'la', 'los', 'las'].map((b) => [a, b])),
];
for (const inf of VERBS) {
  for (const [form, infos] of R.formsOf(inf)) if (!form.includes(' ')) for (const x of infos) addLex(form, x);
  addLex(R.vosPresent(inf), { inf, tense: 'vos' });
  addLex(R.vosImperative(inf), { inf, tense: 'vosimp' });
  const bases: [string, Info][] = [
    ...R.IMP_PERSONS.map((who): [string, Info] => [R.imperative(inf, who), { inf, tense: 'imperativo', imp: who }]),
    [baseInf(inf), { inf, tense: 'infinitivo' }],
    [R.gerund(inf), { inf, tense: 'gerundio' }],
    [R.vosImperative(inf), { inf, tense: 'vosimp' }],
  ];
  for (const [base, info] of bases) for (const cl of CLITIC_SETS) addLex(R.attachClitics(base, cl), { ...info, clitics: cl });
}
const lex = (w: string): Info[] => LEX.get(w.toLowerCase()) ?? [];
const HABER_AUX = new Set(R.conj('haber', 'presente'));

interface Unit {
  toks: Tok[];
  infos: Info[];
  kinds: Set<Kind>;
  colors: Set<Letter>;
}
/** The verbs of a text: one word, or he + participle, or ir a + infinitive. */
function units(toks: Tok[]): Unit[] {
  const out: Unit[] = [];
  const make = (ts: Tok[], infos: Info[], kinds: Kind[]): Unit => ({ toks: ts, infos, kinds: new Set(kinds), colors: new Set(ts.flatMap((t) => [...t.colors])) });
  for (let i = 0; i < toks.length; i++) {
    const t = toks[i];
    const infos = lex(t.lower).filter((x) => !x.clitics);
    const attached = lex(t.lower).filter((x) => x.clitics);
    if (!infos.length && !attached.length) continue;
    const next = toks[i + 1];
    if (HABER_AUX.has(t.lower) && next) {
      const part = lex(next.lower).filter((x) => x.tense === 'participio');
      if (part.length) {
        out.push(make([t, next], part.map((p) => ({ ...p, tense: 'perfecto' })), ['perfecto']));
        i++;
        continue;
      }
    }
    const ir = infos.filter((x) => x.inf === 'ir');
    const third = toks[i + 2];
    if (ir.length && next?.lower === 'a' && third && lex(third.lower).some((x) => x.tense === 'infinitivo')) {
      const kinds: Kind[] = ir.map((x) => x.tense);
      if (ir.some((x) => x.tense === 'presente')) kinds.push('ir-a');
      out.push(make([t, next, third], ir, kinds));
      i += 2;
      continue;
    }
    const kinds: Kind[] = [...infos, ...attached].map((x) => x.tense);
    if (HABER_AUX.has(t.lower)) kinds.push('aux');
    out.push(make([t], [...infos, ...attached], kinds));
  }
  return out;
}

// ---- words that are not verbs, which the lessons colour inside -----------------------------------------------------------

const DIMINUTIVE_BASES = ['casa', 'mesa', 'perro', 'gato', 'rato', 'abuela', 'ahora', 'papel', 'pastel', 'poco', 'boca', 'cerca', 'amigo', 'jugo', 'zumo', 'taza', 'café', 'camión', 'limón', 'corazón', 'pan', 'sol', 'tren', 'flor', 'luz', 'pez'];
const ISIMO_BASES = ['bueno', 'malo', 'grande', 'caro', 'fácil', 'rico', 'largo'];
const AGREEING = ['todo', 'otro', 'mismo', 'demasiado', 'bastante', 'tanto', ...R.ORDINALS];
const NON_VERBS = new Set<string>([
  ...DIMINUTIVE_BASES.flatMap((b) => [R.diminutive(b), R.diminutive(b, 'la'), R.diminutive(b, 'co')]).flatMap((d) => [d, d + 's']),
  ...ISIMO_BASES.flatMap((a) => (['m', 'f'] as const).flatMap((g) => [R.agree(R.isimo(a), g, false), R.agree(R.isimo(a), g, true)])),
  ...AGREEING.flatMap((w) => (['m', 'f'] as const).flatMap((g) => [R.agree(w, g, false), R.agree(w, g, true)])),
  'mí',
]);
/** Words the lessons mark that are neither verbs nor built by the reference: pronouns, prepositions, and the words two countries say differently. */
const OTHER_WORDS = new Set<string>([
  ...['me', 'te', 'se', 'nos', 'os', 'lo', 'la', 'los', 'las', 'le', 'les', 'mí', 'ti', 'vos', 'tú', 'yo', 'usted', 'ustedes'],
  ...['vosotros', 'vosotras', 'nosotros', 'nosotras', 'él', 'ella', 'ellos', 'ellas', 'conmigo', 'contigo'],
  ...['por', 'para', 'en', 'de', 'a', 'con', 'sin', 'no', 'carro', 'coche', 'ahora', 'mismo', 'primero', 'uno'],
]);

// ---- the checks that hold in every lesson ---------------------------------------------------------------------------

/** English words that are also Spanish forms: an English rule uses them as English. */
const ENGLISH = new Set(['a', 'as', 'he', 'has', 'ha', 'me', 'no', 'come', 'era', 'sale', 'son', 've', 'van', 'are', 'red', 'mira', 'dime', 'ten']);
/** The Spanish forms the reference knows in a text. */
const spanishWords = (text: string): string[] =>
  tokenize(text)
    .map((t) => t.lower)
    .filter((w) => (lex(w).length > 0 || NON_VERBS.has(w)) && !ENGLISH.has(w));

/** A word coloured inside (habl{a é}) must be a real form, coloured where its parts meet. */
function insideColourProblems(markup: string): string[] {
  const out: string[] = [];
  for (const t of tokenize(markup)) {
    if (t.segs.length < 2 || t.text.startsWith('-') || !t.segs.some((s) => s.color || s.stem)) continue;
    const infos = lex(t.lower);
    if (!infos.length) {
      if (!NON_VERBS.has(t.lower)) out.push(`"${t.text}" in "${markup}" is no form the reference knows`);
      continue;
    }
    // pronouns at the end: the colour starts where a pronoun starts (comprár{b te}{e lo}, not comprárt{b e}{e lo})
    const att = infos.filter((x) => x.clitics);
    const plain = infos.filter((x) => !x.clitics);
    const fitsClitics = att.some((x) => {
      const cuts = new Set<number>();
      let at = t.text.length - x.clitics!.join('').length;
      for (const c of x.clitics!) {
        cuts.add(at);
        at += c.length;
      }
      cuts.add(t.text.length);
      let pos = 0;
      return t.segs.every((s) => {
        const start = pos;
        pos += s.text.length;
        if (!s.color || s.stem) return true;
        if (s.color === 's' && s.text.length === 1) return true; // the accent that appears: d{s í}melo
        return cuts.has(start) && cuts.has(pos);
      });
    });
    // an ending coloured after the stem: the coloured end is this form's own ending (habl{e a}, not hab{e la}, not comí{b amos})
    const first = t.segs.findIndex((s) => s.color && s.color !== 's' && !s.stem);
    const prefix = t.segs.slice(0, Math.max(first, 0)).map((s) => s.text).join('');
    const tail = R_strip(t.segs.slice(Math.max(first, 0)).map((s) => s.text).join('')).toLowerCase();
    // after its first coloured piece the word stays coloured to its end: {e Hab}la is cut, habl{e a} is not
    const colouredToEnd = first < 0 || t.segs.slice(first).every((s) => s.color || s.stem);
    // the accent that appears in the ending may be marked apart: le{s í}{a ste}
    const accentBefore = first > 0 && t.segs[first - 1].color === 's' && ACCENT.test(t.segs[first - 1].text);
    const tails = [tail, ...(accentBefore ? [R_strip(t.segs.slice(first - 1).map((s) => s.text).join('')).toLowerCase()] : [])];
    const endingFits = first < 0 || (colouredToEnd && (prefix === '' || plain.some((x) => tails.some((e) => ownEndings(x).has(e)))));
    // a changed letter ({s …}) is where the form differs from the plain one: p{s i}d{a ió} (pedió), not {s Hab}la
    const pieces: [number, number][] = [];
    let at = 0;
    for (const s of t.segs) {
      if (s.color === 's') pieces.push([at, at + s.text.length]);
      at += s.text.length;
    }
    const changedFits = !pieces.length || plain.some((x) => {
      const reg = regularOf(x);
      return reg === null || pieces.every(([a, b]) => ACCENT.test(t.lower.slice(a, b)) || [...t.lower.slice(a, b)].some((ch, k) => reg[a + k] !== ch));
    });
    const fitsStem = endingFits && changedFits;
    if (att.length && !plain.length ? !fitsClitics : !(fitsStem || fitsClitics)) out.push(`"${markup}": the colour of "${t.text}" cuts into the word`);
  }
  return out;
}
const R_strip = (s: string): string => s.normalize('NFD').replace(/[\u0300-\u0301]/g, '').normalize('NFC');
/** Every verb ending the reference knows, without accents: the endings of the tenses, the commands, the participle, the gerund. */
const ENDINGS = new Set<string>(
  [
    ...(['ar', 'er', 'ir'] as const).flatMap((c) => R.TENSES.flatMap((t) => R.endings(c, t))),
    ...R.FUTURE_ENDINGS,
    ...R.STRONG_PRETERITE_ENDINGS,
    ...['d', 'ad', 'ed', 'id', 'ado', 'ido', 'ando', 'iendo', 'ar', 'er', 'ir'],
  ].map(R_strip),
);

/** One accented vowel: the accent a lesson marks apart (le{s í}, cre{s í}mos). */
const ACCENT = /^[áéíóú]$/;
/** The endings a form can have, whatever its class (dar takes the -er endings), without accents. */
function ownEndings(x: Info): Set<string> {
  const all = (t: R.Tense, p: number) => (['ar', 'er', 'ir'] as const).map((c) => R.endings(c, t)[p]);
  const SUBJ: Partial<Record<R.ImpPerson, number>> = { usted: 2, nosotros: 3, ustedes: 5 };
  const p = x.person ?? 0;
  const list: Partial<Record<Kind, string[]>> = {
    presente: all('presente', p),
    imperfecto: all('imperfecto', p),
    subjuntivo: all('subjuntivo', p),
    indefinido: [...all('indefinido', p), R.STRONG_PRETERITE_ENDINGS[p], ...(p === 5 ? ['eron'] : [])], // dijeron
    futuro: [R.FUTURE_ENDINGS[p]],
    imperativo: x.imp === 'tú' ? all('presente', 2) : x.imp === 'vosotros' ? ['d', 'ad', 'ed', 'id'] : all('subjuntivo', SUBJ[x.imp!] ?? 2),
    vos: ['ás', 'és', 'ís'],
    vosimp: ['á', 'é', 'í'],
    participio: ['ado', 'ido', 'o'], // llegad{c o}: the -o that never changes
    gerundio: ['ando', 'iendo', 'yendo'],
    infinitivo: ['ar', 'er', 'ir'],
  };
  return new Set((list[x.tense] ?? [...ENDINGS]).map(R_strip));
}
/** The form a verb would have if nothing in it changed (pedió for pidió), or null where there is none. */
function regularOf(x: Info): string | null {
  const inf = baseInf(x.inf);
  const stem = R_strip(inf).slice(0, -2);
  const ar = R.clsOf(inf) === 'ar';
  if (x.tense === 'imperativo') {
    if (x.imp === 'vosotros') return R_strip(inf).slice(0, -1) + 'd';
    return x.imp === 'tú' ? plainForm(inf, 'presente', 2) : plainForm(inf, 'subjuntivo', { usted: 2, nosotros: 3, ustedes: 5 }[x.imp!] ?? 2);
  }
  if (x.tense === 'participio') return stem + (ar ? 'ado' : 'ido');
  if (x.tense === 'gerundio') return stem + (ar ? 'ando' : 'iendo');
  if (x.tense === 'infinitivo') return inf;
  if ((R.TENSES as readonly string[]).includes(x.tense) && x.person !== undefined) return plainForm(inf, x.tense as R.Tense, x.person);
  return null;
}

const PLACEHOLDERS = new Set(['present', 'past', 'adjective', 'pair', 'infinitive', 'person', 'verb', 'noun', 'number']);
const ARTICLES = new Set(['el', 'la', 'los', 'las']);

/** Where the piece of a word stands in the sentence (the index after it), or -1. */
function findPiece(piece: string, toks: string[], from: number): number {
  if (piece.startsWith('-')) {
    const k = toks.findIndex((t, i) => i >= from && t.slice(1).includes(piece.slice(1)));
    return k < 0 ? -1 : k + 1;
  }
  const ws = tokenize(piece).map((t) => t.lower);
  const tries = [ws, ...(ARTICLES.has(ws[0]) && ws.length > 1 ? [ws.slice(1)] : [])];
  for (const w of tries) for (let i = from; i <= toks.length - w.length; i++) if (w.every((x, k) => toks[i + k] === x)) return i + w.length;
  // an infinitive: any form of that verb (levantarse: me levanto)
  if (ws.length === 1 && /(ar|er|ir|ír)(se)?$/.test(ws[0])) {
    const k = toks.findIndex((t, i) => i >= from && lex(t).some((x) => baseInf(x.inf) === baseInf(ws[0])));
    if (k >= 0) return k + 1;
  }
  return -1;
}

/** The word of an item (without a label) is Spanish and stands in its example: "más … que", "señor, señora". */
function wordInExample(word: string, example: string): boolean {
  const toks = tokenize(example).map((t) => t.lower);
  const alts = plainMarkup(word)
    .split(/,|\s\/\s/)
    .map((s) => s.trim())
    .filter(Boolean);
  return alts.some((alt) => {
    const pieces = alt
      .split(/…|\.\.\.|\+/)
      .map((p) => p.replace(/[¿?¡!:]/g, '').trim().toLowerCase())
      .filter((p) => p && !PLACEHOLDERS.has(p));
    let from = 0;
    for (const p of pieces) {
      from = findPiece(p, toks, from);
      if (from < 0) return false;
    }
    return pieces.length > 0;
  });
}

/** A difference marks both sides and flags them, every marked word is one the test knows, and both sides use the same verbs
 * (vosotros against ustedes, tú against vos). */
function diffProblems(diffs: { spain: string; latam: string }[]): string[] {
  const problems: string[] = [];
  for (const d of diffs) {
    const sides = [d.spain, d.latam].map((s) => {
      const { body, flags } = trailingFlags(parseMarkup(s));
      return { s, flags, marked: body.some((x) => 'text' in x && x.color), us: units(tokenize(s)) };
    });
    for (const side of sides) if (!side.flags.length || !side.marked) problems.push(`"${side.s}" needs a mark and a flag`);
    const [sp, la] = sides;
    // every marked word is one the test knows, so a wrong verb form cannot pass as "not a verb"
    for (const side of sides)
      for (const t of tokenize(side.s))
        if (t.colors.size && !lex(t.lower).length && !NON_VERBS.has(t.lower) && !OTHER_WORDS.has(t.lower)) problems.push(`"${side.s}": "${t.text}" is no word the test knows`);
    if (sp.us.length !== la.us.length) {
      problems.push(`"${d.spain}" | "${d.latam}": not the same number of verbs`);
      continue;
    }
    sp.us.forEach((u, i) => {
      const v = la.us[i];
      const infs = new Set(u.infos.map((x) => baseInf(x.inf)));
      if (!v.infos.some((x) => infs.has(baseInf(x.inf)))) problems.push(`"${d.spain}" | "${d.latam}": not the same verb`);
      const vosotros = u.infos.every((x) => x.person === 4 || x.imp === 'vosotros');
      if (vosotros && !v.infos.some((x) => x.person === 5 || x.imp === 'ustedes')) problems.push(`"${d.latam}": not the ustedes form of "${d.spain}"`);
      // duele is also the tú command of doler: a form that is él/ella too is not the tú one
      const tu = u.infos.some((x) => (x.person === 1 && x.tense === 'presente') || x.imp === 'tú') && !u.infos.some((x) => x.person === 2);
      if (la.flags.includes('ar') && tu && !v.infos.some((x) => x.tense === 'vos' || x.tense === 'vosimp')) problems.push(`"${d.latam}": not the vos form`);
    });
  }
  return problems;
}

/** The marked stretches of a text that hold no verb, of the colours asked for. A list of endings (-é, -aste) or the name of a
 * tense marks no verb, and needs none. */
function spansWithoutVerb(markup: string, colour: (c: Letter) => boolean = () => true): string[] {
  const toks = tokenize(markup);
  const us = units(toks);
  return spans(toks)
    .filter((s) => colour(s.color))
    .map((s) => s.toks.map((t) => t.lower))
    .filter((ws) => !ws.every((w) => w.startsWith('-')) && !TENSE_OF_NAME[ws.join(' ')])
    .filter((ws) => !us.some((u) => u.toks.some((t) => ws.includes(t.lower))))
    .map((ws) => ws.join(' '));
}

describe.each(LESSONS.map((l) => [l.topic, l] as const))('%s', (_topic, l) => {
  it('colours a real form, coloured where its parts meet, in its rules, tables and differences', () => {
    const texts = [...ruleTexts(l), ...l.tables.flatMap(tableForms), ...diffSides(l), ...words(l).map((x) => x.w.example)];
    expect(texts.flatMap(insideColourProblems)).toEqual([]);
  });

  it('shows the same Spanish in the rules in every language', () => {
    const labels = new Set([...l.cats.map((c) => c.name.en), ...Object.keys(TENSE_OF_NAME), 'stem', 'accent']);
    const problems: string[] = [];
    for (const r of l.rules)
      for (const p of r.points) {
        const coloured = (s: string) => parseMarkup(s).flatMap((x) => ('text' in x && (x.color || x.stem) ? [x.text] : []));
        const base = coloured(p.en);
        for (const lang of LANGS) {
          const text = p[lang];
          if (!text) {
            problems.push(`${lang}: missing for "${p.en}"`);
            continue;
          }
          const other = coloured(text);
          if (other.length !== base.length) problems.push(`${lang}: "${text}" vs "${p.en}"`);
          else other.forEach((s, i) => !labels.has(base[i]) && s !== base[i] && problems.push(`${lang}: "${s}" vs "${base[i]}" in "${p.en}"`));
          // the Spanish forms written without colour (hablamos, vivimos) too
          const theirs = new Set(tokenize(text).flatMap((t) => [t.lower, ...t.lower.split('-')])); // m{e í}-nek: the Spanish word before a Hungarian ending
          for (const w of spanishWords(p.en)) if (!theirs.has(w)) problems.push(`${lang}: no "${w}" in "${text}" (the English has it)`);
        }
      }
    expect(problems).toEqual([]);
  });

  it('gives every word an example that uses it and marks a form', () => {
    const problems: string[] = [];
    for (const { w } of words(l)) {
      if (!parseMarkup(w.example).some((s) => 'text' in s && s.color)) problems.push(`${w.word}: nothing is marked in "${w.example}"`);
      if (w.label) {
        for (const lang of LANGS) if (!w.label[lang]?.trim()) problems.push(`${w.word}: no ${lang} label`);
        if (w.label.en !== w.word) problems.push(`${w.word}: its English label is "${w.label.en}"`);
      } else if (!wordInExample(w.word, w.example)) problems.push(`${w.word}: not in "${w.example}" (an English description needs a label)`);
    }
    for (const pair of l.mix)
      for (const w of pair) if (!wordInExample(w.word, w.example)) problems.push(`mix ${w.word}: not in "${w.example}"`);
    expect(problems).toEqual([]);
  });

  it('makes every table cell a form of its table', () => {
    const problems: string[] = [];
    for (const t of l.tables) {
      const forms = new Set(tableForms(t).map(plainMarkup));
      for (const c of t.cells) {
        if (c.accept[0] !== plainMarkup(c.form)) problems.push(`${c.id}: accepts "${c.accept[0]}" for "${c.form}"`);
        if (!forms.has(plainMarkup(c.form))) problems.push(`${c.id}: "${c.form}" is not in the table`);
        const row = t.verbs?.find((v) => v.verb === c.verb)?.rows.find((r) => r.person.en === c.person.en);
        if (t.verbs && c.verb && plainMarkup(row?.form ?? '') !== plainMarkup(c.form)) problems.push(`${c.id}: not the form of ${c.verb}, ${c.person.en}`);
      }
    }
    expect(problems).toEqual([]);
  });

  it('marks each difference on both sides, with flags, and the same verb on both sides', () => expect(diffProblems(l.diff)).toEqual([]));
});

// ---- mistakes no lesson teaches but any sentence can make, in the words, pairs, tables, differences and exercises ------------

/** A pronoun after con, para, sin, de, por that should be mí, ti, conmigo or contigo. */
const WRONG_AFTER_PREPOSITION = /(?<!\p{L})(con (mí|ti|yo|tú)|(para|sin|de|por|a|en|hacia|sobre|contra|desde) (yo|tú))(?!\p{L})/iu;
/** primer, tercer with no noun after them (a table cell of one word is the form itself). */
const ORDINAL_WITHOUT_NOUN = /(?<!\p{L})(primer|tercer)(?=\s*([.,;:!?)]|$)| (de|en|y) )/iu;
/** para mi without its accent, where no noun follows (para mi hermano is right). */
const MI_WITHOUT_ACCENT = /(?<!\p{L})(para|sin|de|a|en|por|hacia|sobre|contra|desde) mi(?=\s*([.,;:!?)]|$)| (y|o) )/iu;
const PRONOUNS = new Set(['me', 'te', 'se', 'nos', 'os', 'lo', 'la', 'los', 'las', 'le', 'les']);
const onlyInfinitive = (w: string): boolean => lex(w).length > 0 && lex(w).every((x) => x.tense === 'infinitivo' && !x.clitics);
/** Verbs whose object is a person, who then takes a: veo a alguien, no conozco a nadie (after vino, llamó… nadie is who did it). */
const TAKES_A_PERSON = new Set(['ver', 'conocer', 'buscar', 'esperar', 'invitar', 'ayudar', 'encontrar']);

function sentenceProblems(topic: string, text: string): string[] {
  const plain = plainMarkup(text);
  const toks = tokenize(plain).map((t) => t.lower);
  const out: string[] = [];
  const bad = (why: string) => out.push(`${topic}: "${plain}": ${why}`);
  toks.forEach((t, i) => {
    const next = toks[i + 1] ?? '';
    if (t === 'tí') bad('ti has no accent');
    if (t === 'ningunos' || t === 'ningunas') bad(`"${t}"`);
    if ((t === 'un' || t === 'una') && /^otr[oa]s?$/.test(next)) bad(`"${t} ${next}"`);
    if ((t === 'le' || t === 'les') && ['lo', 'la', 'los', 'las'].includes(next)) bad(`"${t} ${next}" is se ${next}`);
    if ((t === 'habían' || t === 'hubieron') && !lex(next).some((x) => x.tense === 'participio')) bad(`"${t}": there were is había, hubo`);
    if (PRONOUNS.has(t) && onlyInfinitive(next)) bad(`"${t} ${next}": the pronoun goes before the verb or on the end of the infinitive`);
    if (PRONOUNS.has(t) && next === 'no' && lex(toks[i + 2] ?? '').length) bad(`"${t} no": no goes before the pronoun`);
    // no me vio nadie: with a pronoun before the verb, nadie is who did it
    if ((next === 'nadie' || next === 'alguien') && !PRONOUNS.has(toks[i - 1] ?? '') && lex(t).some((x) => TAKES_A_PERSON.has(baseInf(x.inf)))) bad(`"${t} ${next}": a person takes a`);
    if ((t === 'primer' || t === 'tercer') && ['la', 'las', 'una', 'unas'].includes(toks[i - 1] ?? '')) bad(`"${toks[i - 1]} ${t}": a feminine noun keeps the -a`);
  });
  if (WRONG_AFTER_PREPOSITION.test(plain) || MI_WITHOUT_ACCENT.test(plain)) bad('after a preposition: mí, ti, conmigo, contigo');
  // primero and tercero lose the -o only before their noun: tercer piso, but el tercero, primero, segundo, tercero
  if (toks.length > 1 && ORDINAL_WITHOUT_NOUN.test(plain)) bad('primer, tercer without its noun');
  // the most … of: el más alto de la clase, not en
  if (topic === 'comparativos-superlativos')
    toks.forEach((t, i) => {
      if (!ARTICLES.has(t)) return;
      const j = ['más', 'menos'].includes(toks[i + 1]) ? i + 1 : ['más', 'menos'].includes(toks[i + 2]) ? i + 2 : -1;
      if (j >= 0 && toks.slice(j + 2, j + 4).includes('en')) bad('the most … takes de, not en');
    });
  return out;
}

interface RawItem {
  own?: boolean;
  example?: string;
  sentence?: string;
  form?: string;
  options?: string[];
  correct?: number;
  /** Spanish answers, or (from Spanish) the answers in each language. */
  accept?: (string | string[])[] | Record<string, string[]>;
  dir?: string;
  model?: unknown;
}
/** The Spanish of the exercises: the sentence with the right answer in its gap, the models and every accepted answer. */
function exerciseSpanish(file: unknown): string[] {
  const out: string[] = [];
  const exercises = (file as { exercises?: { id: string; items: RawItem[] }[] }).exercises ?? [];
  for (const e of exercises)
    for (const it of e.items) {
      if (it.own) continue;
      const accept = Array.isArray(it.accept) ? it.accept.map((a) => (Array.isArray(a) ? a.join(' ') : a)) : [];
      const model = typeof it.model === 'string' ? [it.model] : [];
      if (e.id === 'pick') out.push(...(it.example ? [it.example] : []), ...(it.sentence ? [it.form ? it.sentence.replace('___', it.form) : it.sentence] : []));
      else if (e.id === 'match') out.push(it.sentence!.replace('___', it.options![0]));
      else if (e.id === 'choice') out.push(it.sentence!.replace('___', it.options![it.correct!]));
      else if (e.id === 'why') out.push(it.sentence!);
      else if (e.id === 'order') out.push(...accept);
      else if (e.id === 'trans') out.push(...(it.dir === 'toEs' ? [...model, ...accept] : [it.sentence!]));
      else if (e.id === 'transform') out.push(it.sentence!, ...model, ...accept);
      else throw new Error(`an exercise this test does not read: ${e.id}`);
    }
  return out;
}

/** The Spanish an older page holds outside its exercises: its words' examples, its story, and the Spanish of every sentence's
 * translation (`tr`, `prompt`, `model`), in any file. Explanations are left out: they name forms (la forma de yo). */
function pageSpanish(file: unknown): string[] {
  const out: string[] = [];
  const walk = (v: unknown, key: string, parent: string): void => {
    if (typeof v === 'string') {
      if (key === 'example' || (key === 'es' && ['tr', 'prompt', 'model'].includes(parent))) out.push(v.replace(/\*/g, ''));
    } else if (Array.isArray(v)) v.forEach((x) => walk(x, key, parent));
    else if (v && typeof v === 'object') for (const [k, x] of Object.entries(v)) walk(x, k, key);
  };
  walk(file, '', '');
  const parts = (file as { page?: { example?: { parts: { text: string }[] } } }).page?.example?.parts;
  if (parts) out.push(parts.map((x) => x.text).join(''));
  return out;
}

describe('every Spanish sentence of the lessons', () => {
  it('has a file for every lesson of the app, and no other', () => {
    expect(LESSONS.map((l) => l.topic).sort()).toEqual([...A2_TOPICS].sort());
  });
  it('names the short ordinals only before a noun in the titles, here and in the course list', () => {
    const problems = LESSONS.flatMap((l) => [l.title, l.sub].flatMap((t) => LANGS.map((lang) => t[lang] ?? '')).filter((t) => ORDINAL_WITHOUT_NOUN.test(t)).map((t) => `${l.topic}: ${t}`));
    // the same lesson's title in the course list (syllabus, with its German and Hungarian) and in the older lesson pages
    const DATA = path.join(__dirname, '../../../data');
    const read = (f: string): unknown => JSON.parse(fs.readFileSync(path.join(DATA, f), 'utf8'));
    const titles: string[] = [];
    const walk = (v: unknown, key: string, parent: string): void => {
      if (typeof v === 'string') {
        if (key === 'title' || parent === 'title') titles.push(v);
      } else if (Array.isArray(v)) v.forEach((x) => walk(x, key, parent));
      else if (v && typeof v === 'object') for (const [k, x] of Object.entries(v)) walk(x, k, key);
    };
    const pages = fs.readdirSync(path.join(DATA, 'games/grammar/es')).filter((f) => f.endsWith('.json'));
    for (const f of ['grammar/syllabus.json', 'games/grammar-de/syllabus.json', 'games/grammar-hu/syllabus.json', ...pages.map((x) => `games/grammar/es/${x}`)]) walk(read(f), '', '');
    // the German and Hungarian of the older pages are kept by their English text
    const known = new Set(titles);
    for (const lang of ['de', 'hu'])
      for (const f of pages.filter((x) => fs.existsSync(path.join(DATA, `games/grammar-${lang}/es/${x}`))))
        for (const [en, other] of Object.entries(read(`games/grammar-${lang}/es/${f}`) as Record<string, string>)) if (known.has(en)) titles.push(other);
    expect(titles.length).toBeGreaterThan(100);
    expect([...problems, ...titles.filter((t) => ORDINAL_WITHOUT_NOUN.test(t))]).toEqual([]);
  });
  it('makes none of the mistakes a learner would copy', () => {
    const problems: string[] = [];
    for (const f of FILES) {
      const items = ((f as unknown as { exercises: { items: RawItem[] }[] }).exercises ?? []).flatMap((e) => e.items).filter((it) => !it.own);
      expect([f.topic, exerciseSpanish(f).length >= items.length]).toEqual([f.topic, true]);
      const texts = [
        ...exerciseSpanish(f),
        ...pageSpanish(f),
        ...(f.format === 2 ? [...words(f).map((x) => x.w.example), ...f.mix.flat().map((w) => w.example), ...diffSides(f), ...f.tables.flatMap(tableForms)] : []),
      ];
      for (const t of texts) problems.push(...sentenceProblems(f.topic, t));
    }
    expect(problems).toEqual([]);
  });
  it('catches each of those mistakes', () => {
    const caught = (topic: string, text: string) => sentenceProblems(topic, text).length > 0;
    expect(['Es para tí.', 'No hay ningunos.', 'Quiero un otro café.', 'Le lo doy.', 'Habían muchas personas.', 'Voy a te ver.', 'Me no gusta.', 'Ven con mí.', 'Es para yo.', 'No conozco nadie.', 'Es para mi.', 'No quiero ver nadie.', 'Es la primer vez.', 'Vivo en el tercer.'].filter((x) => !caught('x', x))).toEqual([]);
    expect(caught('comparativos-superlativos', 'Es el más alto en la clase.')).toBe(true);
    expect(['Es para ti.', 'Se lo doy.', 'Había muchas personas.', 'Habían comido.', 'Voy a verte.', 'No me gusta.', 'Ven conmigo.', 'Entre tú y yo.', 'No conozco a nadie.', 'No vino nadie.', 'No me vio nadie.', 'Es para mi hermano.', 'Vivo en el tercer piso.', 'Es el tercero.'].filter((x) => caught('x', x))).toEqual([]);
    expect(caught('comparativos-superlativos', 'Es el más alto de la clase.')).toBe(false);
  });
});

describe('the checks themselves', () => {
  it('find a colour that cuts a word wrong, and let a right one pass', () => {
    const bad = ['{e Hab}la', 'hab{e la}', 'comí{b amos}', 'hablab{b a}', '{s Hab}la', 'pi{s d}ió', 'comprárt{b e}{e lo}'];
    const good = ['habl{e a}', 'p{s i}d{a ió}', 'le{s í}{a ste}', 'comprár{b te}{e lo}', 'habla{e d}', '{t hablar}{e ás}', 'v{s e}{b ía}', '{s tuv}{a ieron}'];
    expect(bad.filter((x) => !insideColourProblems(x).length)).toEqual([]);
    expect(good.flatMap(insideColourProblems)).toEqual([]);
  });
  it('find a difference with an unknown word, other verbs, or the tú form for vos', () => {
    const bad = [
      { spain: 'vosotros {b hablábais} {:es}', latam: 'ustedes {b hablaban} {:la}' },
      { spain: 'tú sab{e es} {:es}', latam: 'vos sab{e es} {:ar}' },
      { spain: '{e habláis} {:es}', latam: '{e hablan} y {e comen} {:la}' },
      { spain: 'vosotros {e habláis} {:es}', latam: 'ustedes {e comen} {:la}' },
    ];
    expect(bad.filter((d) => !diffProblems([d]).length)).toEqual([]);
    expect(diffProblems([{ spain: 'tú sab{e es} {:es}', latam: 'vos sab{e és} {:ar}' }, { spain: 'vosotros habl{b abais} {:es}', latam: 'ustedes habl{b aban} {:la}' }])).toEqual([]);
  });
  it('find a tense colour that marks no verb', () => {
    expect(spansWithoutVerb('Hoy {a hoy comida} y {c he comido}.')).toEqual(['hoy comida']);
    expect(spansWithoutVerb('{b -aba, -abas}, the {d present}')).toEqual([]);
    expect(tenseProblems('perfecto', 'Hoy {a comida}.', true)).toHaveLength(1);
  });
});

// ---- the tenses: the colour of a marked verb is its tense ------------------------------------------------------------------

const TENSE_OF_NAME: Record<string, Kind> = { preterite: 'indefinido', imperfect: 'imperfecto', 'present perfect': 'perfecto', present: 'presente', future: 'futuro' };
const TENSE_COLORS: Record<string, Partial<Record<Letter, Kind[]>>> = {
  'indefinido-regular': { a: ['indefinido'], d: ['presente'] },
  'indefinido-irregular': { a: ['indefinido'], b: ['imperfecto'] },
  imperfecto: { b: ['imperfecto'], d: ['presente'] },
  'futuro-simple': { e: ['futuro'], d: ['presente'] },
  perfecto: { c: ['perfecto'], a: ['indefinido'] },
  'perfecto-vs-indefinido': { a: ['indefinido'], c: ['perfecto'] },
  'marcadores-temporales': { a: ['indefinido'], b: ['imperfecto'], c: ['perfecto'], d: ['presente'], e: ['futuro', 'ir-a'] },
  'haber-impersonal-tiempos': { e: ['presente'], b: ['imperfecto'], a: ['indefinido'], c: ['perfecto'] },
};

function tenseProblems(topic: string, markup: string, mustMark: boolean, rule = false): string[] {
  const map = TENSE_COLORS[topic];
  const out: string[] = [];
  const toks = tokenize(markup);
  const us = units(toks);
  for (const u of us) {
    const cs = [...u.colors].filter((c) => map[c]);
    if (cs.length !== 1) continue;
    const allowed = [...map[cs[0]]!, ...(rule && cs[0] === 'c' ? (['aux'] as Kind[]) : [])];
    if (![...u.kinds].some((k) => allowed.includes(k))) out.push(`"${u.toks.map((t) => t.text).join(' ')}" in "${markup}" is not ${allowed.join(' or ')}`);
  }
  if (mustMark) for (const w of spansWithoutVerb(markup, (c) => !!map[c])) out.push(`"${w}" in "${markup}" marks no verb`);
  return out;
}

describe.each(Object.keys(TENSE_COLORS))('the tenses of %s', (topic) => {
  const l = lesson(topic);
  it('names each colour after the tense it marks', () => {
    for (const c of l.cats) expect(TENSE_COLORS[topic][c.color]?.[0]).toBe(TENSE_OF_NAME[c.name.en]);
  });
  it('marks verbs of the tense of their colour in the rules, words, pairs and differences', () => {
    const problems = [
      ...ruleTexts(l).flatMap((t) => tenseProblems(topic, t, true, true)),
      ...words(l).flatMap(({ w }) => tenseProblems(topic, w.example, true)),
      ...l.mix.flat().flatMap((w) => tenseProblems(topic, w.word, true)),
      ...diffSides(l).flatMap((s) => tenseProblems(topic, s, true)),
    ];
    expect(problems).toEqual([]);
  });
});

// ---- the rules, one claim at a time ---------------------------------------------------------------------------------------

/** The rule says this (in English; the same Spanish in Hungarian and German is checked above). */
function says(topic: string, text: string): void {
  const all = ruleTexts(lesson(topic));
  if (!all.some((p) => p.includes(text))) throw new Error(`${topic}: no rule says "${text}" (rules: ${all.join(' | ')})`);
}
const PERSONS = ['yo', 'tú', 'él/ella/usted', 'nosotros', 'vosotros', 'ellos/ellas/ustedes'];
const personOf = (label: string): number => PERSONS.indexOf(plainMarkup(label).trim());
const accented = (s: string) => /[áéíóú]/.test(s);
/** The form a plain verb would have: stem + ending, nothing changed. */
const plainForm = (inf: string, tense: R.Tense, p: number): string =>
  (tense === 'futuro' ? baseInf(inf) : R_strip(baseInf(inf)).slice(0, -2)) + R.endings(R.clsOf(baseInf(inf)), tense)[p];
const allVerbs = VERBS.map(baseInf).filter((v, i, a) => a.indexOf(v) === i);
/** Verbs built on another one (mantener, deshacer): they follow their base, so a list of "the only ones" leaves them out. */
const COMPOUNDS = new Set(['mantener', 'deshacer', 'despedir', 'devolver']);

/** Every row of a verb table, against the reference (`person` is the row label). */
function checkVerbTable(topic: string, expected: (verb: string, person: string) => string): void {
  const problems: string[] = [];
  for (const t of lesson(topic).tables)
    for (const v of t.verbs ?? [])
      for (const r of v.rows) {
        const want = expected(v.verb, r.person.en);
        if (plainMarkup(r.form) !== want) problems.push(`${v.verb}, ${r.person.en}: "${plainMarkup(r.form)}", the reference says "${want}"`);
      }
  expect(problems).toEqual([]);
}
function checkGrid(topic: string, id: string, expected: (row: string, col: number) => string | null): void {
  const t = lesson(topic).tables.find((x) => x.id === id)!;
  const problems: string[] = [];
  for (const row of t.rows ?? []) {
    const label = 'text' in row[0] ? row[0].text.en : plainMarkup(row[0].form);
    row.slice(1).forEach((c, i) => {
      const got = 'form' in c ? plainMarkup(c.form) : c.text.en;
      const want = expected(label, i + 1);
      if (want !== null && got !== want) problems.push(`${label}, column ${i + 1}: "${got}", the reference says "${want}"`);
    });
  }
  expect(problems).toEqual([]);
}

describe('indefinido-regular', () => {
  const T = 'indefinido-regular';
  it('has the regular endings, with the accent only in yo and él/ella', () => {
    says(T, '-ar: drop -ar, add {a -é, -aste, -ó, -amos, -asteis, -aron}');
    says(T, '-er and -ir: drop it, add {a -í, -iste, -ió, -imos, -isteis, -ieron}');
    says(T, 'Only yo and él/ella carry an accent: habl{a é}, habl{a ó}');
    expect(R.endings('ar', 'indefinido')).toEqual(['é', 'aste', 'ó', 'amos', 'asteis', 'aron']);
    expect(R.endings('er', 'indefinido')).toEqual(['í', 'iste', 'ió', 'imos', 'isteis', 'ieron']);
    expect(R.endings('ir', 'indefinido')).toEqual(R.endings('er', 'indefinido'));
    for (const c of ['ar', 'er', 'ir'] as const) expect(R.endings(c, 'indefinido').map(accented)).toEqual([true, false, true, false, false, false]);
  });
  it('says right which nosotros forms look like the present', () => {
    says(T, 'nosotros looks like the present in -ar and -ir: hablamos, vivimos');
    says(T, '-er is different: comemos now, com{a imos} back then');
    for (const v of ['hablar', 'vivir']) expect(R.conj(v, 'indefinido')[3]).toBe(R.conj(v, 'presente')[3]);
    expect(R.conj('comer', 'indefinido')[3]).toBe('comimos');
    expect(R.conj('comer', 'presente')[3]).toBe('comemos');
    says(T, 'A group: vosotros habl{a asteis} {:es}, ustedes habl{a aron} {:la}');
  });
  it('has only fully regular verbs in its table and its words', () => {
    checkVerbTable(T, (v, p) => R.conj(v, 'indefinido')[personOf(p)]);
    const verbs = lesson(T).tables[0].verbs!.map((v) => v.verb);
    expect(verbs.filter((v) => !R.isRegularIn(v, 'indefinido'))).toEqual([]);
    const marked = words(lesson(T)).flatMap(({ w }) => units(tokenize(w.example)).filter((u) => u.colors.has('a')));
    expect(marked.filter((u) => !u.infos.some((x) => x.tense === 'indefinido' && R.isRegularIn(x.inf, 'indefinido'))).map((u) => u.toks[0].text)).toEqual([]);
  });
});

describe('indefinido-irregular', () => {
  const T = 'indefinido-irregular';
  const STRONG = ['tener', 'estar', 'poder', 'hacer', 'poner', 'saber', 'venir', 'decir', 'querer', 'traer', 'andar', 'haber', 'conducir'];
  it('has the endings of the new stems, without accents', () => {
    says(T, 'New stem + {a -e, -iste, -o, -imos, -isteis, -ieron}: {s tuv}{a e}, {s tuv}{a o}');
    expect(R.STRONG_PRETERITE_ENDINGS).toEqual(['e', 'iste', 'o', 'imos', 'isteis', 'ieron']);
    for (const v of STRONG) expect(R.conj(v, 'indefinido').filter(accented)).toEqual([]);
    says(T, 'Stem ending in j: {a -eron}, not -ieron: {s dij}{a eron}, {s traj}{a eron}');
    for (const v of ['decir', 'traer', 'conducir']) expect(R.conj(v, 'indefinido')[5]).toMatch(/jeron$/);
    says(T, 'hacer: {s hic}{a e}, but él/ella {s hiz}{a o}');
    expect(R.conj('hacer', 'indefinido').slice(0, 3)).toEqual(['hice', 'hiciste', 'hizo']);
    says(T, 'ser and ir share the same forms: {s fui}, {s fue}, {s fueron}');
    expect(R.conj('ser', 'indefinido')).toEqual(R.conj('ir', 'indefinido'));
    expect(R.conj('ir', 'indefinido')).toEqual(['fui', 'fuiste', 'fue', 'fuimos', 'fuisteis', 'fueron']);
    says(T, 'dar takes the -er endings: d{a i}, d{a iste}, d{a io}');
    expect(R.conj('dar', 'indefinido')).toEqual(R.endings('er', 'indefinido').map((e) => 'd' + R_strip(e)));
  });
  it('changes the vowel of the -ir verbs that change in the present, only in él/ella and ellos', () => {
    says(T, 'p{s i}d{a ió}, d{s u}rm{a ieron}');
    says(T, 'yo, tú, nosotros keep the vowel: pedí, dormí, leímos');
    const ir = allVerbs.filter((v) => R.clsOf(v) === 'ir' && v !== 'ir' && !['decir', 'venir', 'conducir', 'oír', 'salir'].includes(v));
    const changesInPresent = (v: string) => R_strip(R.conj(v, 'presente')[0]) !== R_strip(plainForm(v, 'presente', 0));
    for (const v of ir) {
      const changed = [0, 1, 2, 3, 4, 5].filter((p) => R_strip(R.conj(v, 'indefinido')[p]) !== R_strip(plainForm(v, 'indefinido', p)));
      expect([v, changed]).toEqual([v, changesInPresent(v) ? [2, 5] : []]);
    }
    // so the rule needs its "that change in the present": vivir, recibir and escribir are -ir verbs that keep the e
    expect(['vivir', 'recibir', 'escribir'].map((v) => R.conj(v, 'indefinido')[2])).toEqual(['vivió', 'recibió', 'escribió']);
    says(T, '-ir verbs that change in the present');
    expect(R.conj('pedir', 'indefinido')[0]).toBe('pedí');
    expect(R.conj('dormir', 'indefinido')[0]).toBe('dormí');
    expect(R.conj('leer', 'indefinido')[3]).toBe('leímos');
  });
  it('turns the i of leer, creer, oír, caer into y', () => {
    says(T, 'leer, creer, oír, caer: i becomes {s y}: le{s y}{a ó}, o{s y}{a eron}');
    for (const v of ['leer', 'creer', 'oír', 'caer']) {
      const f = R.conj(v, 'indefinido');
      expect([f[2], f[5]].every((x) => x.includes('y'))).toBe(true);
      expect([f[0], f[1], f[3], f[4]].some((x) => x.includes('y'))).toBe(false);
    }
  });
  it('changes the spelling of -car, -gar, -zar only in yo', () => {
    says(T, '-car becomes {s qu}: bus{s qu}{a é}');
    says(T, '-gar becomes {s gu}: lle{s gu}{a é}');
    says(T, '-zar becomes {s c}: empe{s c}{a é}');
    for (const [v, yo] of [['buscar', 'busqué'], ['llegar', 'llegué'], ['empezar', 'empecé'], ['explicar', 'expliqué']]) {
      expect(R.conj(v, 'indefinido')[0]).toBe(yo);
      expect([1, 2, 3, 4, 5].every((p) => R.conj(v, 'indefinido')[p] === plainForm(v, 'indefinido', p))).toBe(true);
    }
  });
  it('has the reference forms in its table, and only verbs that change', () => {
    checkVerbTable(T, (v, p) => {
      const i = personOf(p);
      const f = R.conj(v, 'indefinido')[i];
      return v.endsWith('se') ? `${R.REFLEXIVE_PRONOUNS[i]} ${f}` : f;
    });
    const verbs = lesson(T).tables[0].verbs!.map((v) => v.verb);
    expect(verbs.filter((v) => R.isRegularIn(v, 'indefinido'))).toEqual([]);
    const marked = words(lesson(T)).flatMap(({ w }) => units(tokenize(w.example)).filter((u) => u.colors.has('a')));
    const changed = (u: Unit) => u.infos.some((x) => x.tense === 'indefinido' && u.toks[0].lower !== plainForm(x.inf, 'indefinido', x.person!));
    expect(marked.filter((u) => !changed(u)).map((u) => u.toks[0].text)).toEqual([]);
  });
});

describe('imperfecto', () => {
  const T = 'imperfecto';
  it('has the endings, with the accent where the rule says', () => {
    says(T, '-ar: {b -aba, -abas, -aba, -ábamos, -abais, -aban}');
    says(T, '-er and -ir: {b -ía, -ías, -ía, -íamos, -íais, -ían}');
    expect(R.endings('ar', 'imperfecto')).toEqual(['aba', 'abas', 'aba', 'ábamos', 'abais', 'aban']);
    expect(R.endings('er', 'imperfecto')).toEqual(['ía', 'ías', 'ía', 'íamos', 'íais', 'ían']);
    expect(R.endings('ir', 'imperfecto')).toEqual(R.endings('er', 'imperfecto'));
    says(T, 'The í always has its accent; in -ar only -{b á}bamos does');
    expect(R.endings('er', 'imperfecto').every((e) => e.includes('í'))).toBe(true);
    expect(R.endings('ar', 'imperfecto').map(accented)).toEqual([false, false, false, true, false, false]);
  });
  it('has only three irregular verbs, and yo looks like él/ella', () => {
    // The reference's list of irregular verbs was checked against Jehle's 637 verbs: no other verb changes here.
    says(T, 'Only three irregular verbs: ser {s era}, ir {s iba}, ver v{s e}{b ía}');
    expect(allVerbs.filter((v) => !R.isRegularIn(v, 'imperfecto')).sort()).toEqual(['ir', 'ser', 'ver']);
    expect(['ser', 'ir', 'ver'].map((v) => R.conj(v, 'imperfecto')[0])).toEqual(['era', 'iba', 'veía']);
    says(T, 'yo and él/ella look the same: habl{b aba}');
    for (const v of allVerbs) expect(R.conj(v, 'imperfecto')[0]).toBe(R.conj(v, 'imperfecto')[2]);
  });
  it('has the reference forms in its table', () => checkVerbTable(T, (v, p) => R.conj(v, 'imperfecto')[personOf(p)]));
});

describe('futuro-simple', () => {
  const T = 'futuro-simple';
  it('adds the same endings to the whole infinitive', () => {
    says(T, 'Whole infinitive + {e -é, -ás, -á, -emos, -éis, -án}');
    says(T, 'Same endings for -ar, -er and -ir');
    expect(R.FUTURE_ENDINGS).toEqual(['é', 'ás', 'á', 'emos', 'éis', 'án']);
    for (const v of ['hablar', 'comer', 'vivir']) expect(R.conj(v, 'futuro')).toEqual(R.FUTURE_ENDINGS.map((e) => v + e));
    says(T, 'Every form has an accent, except nosotros: hablar{e emos}');
    expect(R.FUTURE_ENDINGS.map(accented)).toEqual([true, true, true, false, true, true]);
  });
  it('changes only the stem of the irregular ones, never the ending', () => {
    says(T, 'Some common verbs change their {s stem}, never the ending');
    // the irregular future stems of the RAE's tables (and of Jehle's): every other verb keeps its whole infinitive
    const STEMS: Record<string, string> = {
      decir: 'dir', hacer: 'har', poder: 'podr', poner: 'pondr', querer: 'querr', saber: 'sabr', salir: 'saldr',
      tener: 'tendr', venir: 'vendr', haber: 'habr', caber: 'cabr', valer: 'valdr', mantener: 'mantendr', deshacer: 'deshar',
    };
    for (const v of allVerbs) expect([v, R.conj(v, 'futuro')]).toEqual([v, R.FUTURE_ENDINGS.map((e) => (STEMS[v] ?? R_strip(v)) + e)]);
    says(T, 'hay becomes ha{s br}{e á}');
    expect(R.conj('haber', 'futuro')[2]).toBe('habrá');
    says(T, 'A guess about now: {e estará} en casa');
    says(T, 'si estudias, {e aprobarás}');
    expect([R.conj('estar', 'futuro')[2], R.conj('estudiar', 'presente')[1], R.conj('aprobar', 'futuro')[1]]).toEqual(['estará', 'estudias', 'aprobarás']);
  });
  it('has the reference forms in its table', () => checkVerbTable(T, (v, p) => R.conj(v, 'futuro')[personOf(p)]));
});

describe('imperativo-afirmativo', () => {
  const T = 'imperativo-afirmativo';
  it('makes the tú command like the él/ella present, except eight short ones', () => {
    says(T, 'Same as the él/ella present: habl{e a}, com{e e}, escrib{e e}');
    says(T, 'Eight short ones to learn: {s di, haz, ve, pon, sal, sé, ten, ven}');
    const short = allVerbs.filter((v) => !COMPOUNDS.has(v) && R.imperative(v, 'tú') !== R.conj(v, 'presente')[2]);
    expect(short.sort()).toEqual(['decir', 'hacer', 'ir', 'poner', 'salir', 'ser', 'tener', 'venir']);
    expect(['decir', 'hacer', 'ir', 'poner', 'salir', 'ser', 'tener', 'venir'].map((v) => R.imperative(v, 'tú'))).toEqual(['di', 'haz', 've', 'pon', 'sal', 'sé', 'ten', 'ven']);
  });
  it('flips the vowel for usted and ustedes', () => {
    says(T, 'The vowel flips. -ar: habl{e e}, habl{e en}; -er/-ir: com{e a}, com{e an}');
    expect(['usted', 'ustedes'].map((w) => R.imperative('hablar', w as R.ImpPerson))).toEqual(['hable', 'hablen']);
    expect(['usted', 'ustedes'].map((w) => R.imperative('comer', w as R.ImpPerson))).toEqual(['coma', 'coman']);
    says(T, 'Irregular: di{s g}{e a}, ha{s g}{e a}, {s vay}{e a}, pon{s g}{e a}, sal{s g}{e a}, {s se}{e a}, ten{s g}{e a}, ven{s g}{e a}');
    expect(['decir', 'hacer', 'ir', 'poner', 'salir', 'ser', 'tener', 'venir'].map((v) => R.imperative(v, 'usted'))).toEqual(['diga', 'haga', 'vaya', 'ponga', 'salga', 'sea', 'tenga', 'venga']);
  });
  it('has the let’s form, the pronouns and the group of friends right', () => {
    says(T, 'nosotros: habl{e emos}, com{e amos}, but ir is {e vamos}');
    expect(['hablar', 'comer', 'ir'].map((v) => R.imperative(v, 'nosotros'))).toEqual(['hablemos', 'comamos', 'vamos']);
    says(T, 'Pronouns stick to the end: di{e me}, siénta{e te}');
    expect([R.attachClitics(R.imperative('decir', 'tú'), ['me']), R.attachClitics(R.imperative('sentarse', 'tú'), ['te'])]).toEqual(['dime', 'siéntate']);
    says(T, 'A group of friends: habla{e d} {:es}, habl{e en} {:la}');
    expect([R.imperative('hablar', 'vosotros'), R.imperative('hablar', 'ustedes')]).toEqual(['hablad', 'hablen']);
  });
  it('has the reference forms in its table', () => checkVerbTable(T, (v, p) => R.imperative(v, p as R.ImpPerson)));
  it('marks the command of the person spoken to in the words', () => {
    const problems: string[] = [];
    for (const { w, g } of words(lesson(T))) {
      const who: R.ImpPerson[] = g.title.en.includes('(tú)') ? ['tú'] : g.title.en.startsWith('Formal') ? [/niños/i.test(w.example) ? 'ustedes' : 'usted'] : ['nosotros'];
      for (const u of units(tokenize(w.example)).filter((x) => x.colors.size))
        if (!u.infos.some((x) => x.tense === 'imperativo' && who.includes(x.imp!))) problems.push(`${w.example}: not the ${who} command`);
      for (const x of spansWithoutVerb(w.example)) problems.push(`${w.example}: "${x}" marks no verb`);
    }
    expect(problems).toEqual([]);
  });
});

describe('imperativo-negativo', () => {
  const T = 'imperativo-negativo';
  it('flips the vowel after no', () => {
    says(T, '-ar: no habl{e es}, no habl{e e}, no habl{e en}');
    says(T, '-er and -ir: no com{e as}, no com{e a}, no com{e an}');
    const who: R.ImpPerson[] = ['tú', 'usted', 'ustedes'];
    expect(who.map((w) => R.negImperative('hablar', w))).toEqual(['no hables', 'no hable', 'no hablen']);
    expect(who.map((w) => R.negImperative('comer', w))).toEqual(['no comas', 'no coma', 'no coman']);
    says(T, "Let's not: no habl{e emos}, no {s vay}{e amos}");
    expect([R.negImperative('hablar', 'nosotros'), R.negImperative('ir', 'nosotros')]).toEqual(['no hablemos', 'no vayamos']);
  });
  it('loses the short forms, and keeps the irregular stems and the spelling', () => {
    says(T, 'The short forms are gone: ven, but no ven{s g}{e as}');
    expect([R.imperative('venir', 'tú'), R.negImperative('venir', 'tú')]).toEqual(['ven', 'no vengas']);
    says(T, 'Irregular: no di{s g}{e as}, no ha{s g}{e as}, no {s vay}{e as}, no {s se}{e as}');
    expect(['decir', 'hacer', 'ir', 'ser'].map((v) => R.negImperative(v, 'tú'))).toEqual(['no digas', 'no hagas', 'no vayas', 'no seas']);
    says(T, 'Spelling: bus{s qu}{e es}, lle{s gu}{e es}, cru{s c}{e es}');
    expect(['buscar', 'llegar', 'cruzar'].map((v) => R.negImperative(v, 'tú'))).toEqual(['no busques', 'no llegues', 'no cruces']);
    says(T, 'The pronoun goes before the verb: no {e te} preocupes, no {e lo} comas');
  });
  it('has the reference forms in its table', () => checkVerbTable(T, (v, p) => R.negImperative(v, p as R.ImpPerson)));
  it('marks no + the subjunctive of the person spoken to in the words', () => {
    const problems: string[] = [];
    for (const { w, g } of words(lesson(T))) {
      const person = g.title.en.includes('(tú)') ? 1 : g.title.en.startsWith('Formal') ? (/niños/i.test(w.example) ? 5 : 2) : 3;
      const toks = tokenize(w.example);
      for (const s of spans(toks)) {
        const verb = s.toks[s.toks.length - 1];
        const pronouns = s.toks.slice(0, -1).map((t) => t.lower);
        if (toks[s.toks[0].i - 1]?.lower !== 'no') problems.push(`${w.example}: no "no" before the command`);
        if (!pronouns.every((p) => (R.CLITICS as readonly string[]).includes(p))) problems.push(`${w.example}: only pronouns go between no and the verb`);
        if (!lex(verb.lower).some((x) => x.tense === 'subjuntivo' && x.person === person)) problems.push(`${w.example}: "${verb.text}" is not the subjunctive of person ${person}`);
      }
    }
    expect(problems).toEqual([]);
  });
});

describe('imperativo-pronombres', () => {
  const T = 'imperativo-pronombres';
  it('joins the pronouns to the command, person first, with the accent the stress needs', () => {
    says(T, 'The pronoun sticks to the end: di{e me}, haz{e lo}');
    expect([R.attachClitics('di', ['me']), R.attachClitics('haz', ['lo'])]).toEqual(['dime', 'hazlo']);
    says(T, 'Two pronouns: person first, then thing: d{s í}{e melo}');
    expect(R.attachClitics('di', ['me', 'lo'])).toBe('dímelo');
    says(T, 'le and les become {e se} before lo, la: d{s á}{e selo}');
    expect([R.cliticPair('le', 'lo'), R.cliticPair('les', 'la'), R.attachClitics('da', ['se', 'lo'])]).toEqual(['se lo', 'se la', 'dáselo']);
    says(T, 'ustedes: siénten{e se}, the -n stays in the verb');
    expect(R.attachClitics(R.imperative('sentarse', 'ustedes'), ['se'])).toBe('siéntense');
    says(T, 'Stressed syllable third from the end or earlier: {s accent}: d{s í}melo, si{s é}ntate');
    says(T, 'Second from the end: no accent: dime, hazlo');
    expect(R.attachClitics(R.imperative('sentarse', 'tú'), ['te'])).toBe('siéntate');
  });
  it('puts the pronouns before the verb after no, with no accent', () => {
    says(T, 'no + pronoun + verb: no {e me lo} digas, no {e te} sientes');
    says(T, 'No accent appears');
    expect([R.negImperative('decir', 'tú'), R.negImperative('sentarse', 'tú')]).toEqual(['no digas', 'no sientes']);
  });
  it('has the reference forms in its table', () => {
    checkVerbTable(T, (label, person) => {
      const [inf, ...given] = label.split(' + ');
      const [whoText, mode] = person.split(', ');
      const who = whoText as R.ImpPerson;
      const reflexive = inf.endsWith('se') ? [R.REFLEXIVE_PRONOUNS[{ tú: 1, usted: 2, nosotros: 3, vosotros: 4, ustedes: 5 }[who]]] : [];
      const pronouns = [...reflexive, ...given];
      if (mode === 'do') return R.attachClitics(R.imperative(inf, who), pronouns);
      return `no ${pronouns.join(' ')} ${R.negImperative(inf, who).slice(3)}`;
    });
  });
  it('marks a command with its pronouns, or the pronouns after no, in the words', () => {
    const problems: string[] = [];
    for (const { w, g } of words(lesson(T))) {
      const toks = tokenize(w.example);
      for (const s of spans(toks)) {
        if (g.title.en === 'Do it') {
          const who = w.gloss.en.includes('(usted)') ? 'usted' : 'tú';
          if (!lex(s.toks[0].lower).some((x) => x.tense === 'imperativo' && x.clitics && x.imp === who)) problems.push(`${w.example}: not a ${who} command with pronouns`);
        } else {
          const next = toks[s.toks[s.toks.length - 1].i + 1];
          if (toks[s.toks[0].i - 1]?.lower !== 'no' || !s.toks.every((t) => (R.CLITICS as readonly string[]).includes(t.lower))) problems.push(`${w.example}: not no + pronouns`);
          if (!next || !lex(next.lower).some((x) => x.tense === 'subjuntivo' && x.person === 1)) problems.push(`${w.example}: no tú subjunctive after the pronouns`);
        }
      }
    }
    expect(problems).toEqual([]);
  });
});

describe('perfecto', () => {
  const T = 'perfecto';
  it('builds he, has, ha… + the participle', () => {
    says(T, '{c he, has, ha, hemos, habéis, han} + participle');
    expect(R.conj('haber', 'presente')).toEqual(['he', 'has', 'ha', 'hemos', 'habéis', 'han']);
    says(T, '-ar: {c -ado}, -er and -ir: {c -ido}');
    expect(['hablar', 'comer', 'vivir'].map(R.participle)).toEqual(['hablado', 'comido', 'vivido']);
    says(T, 'Some participles are irregular: {s hecho}, {s visto}, {s dicho}');
    expect(['hacer', 'ver', 'decir'].map(R.participle)).toEqual(['hecho', 'visto', 'dicho']);
    says(T, 'The participle never changes: ellas han llegad{c o}');
    expect(R.perfecto('llegar')[5]).toBe('han llegado');
  });
  it('puts nothing between he and the participle in any example', () => {
    says(T, 'Nothing goes between the two: no {c he} comido, lo {c he} visto');
    const problems: string[] = [];
    for (const l of LESSONS)
      for (const text of [...words(l).map((x) => x.w.example), ...diffSides(l), ...l.mix.flat().map((w) => w.example)]) {
        const toks = tokenize(text);
        toks.forEach((t, i) => {
          if (HABER_AUX.has(t.lower) && !lex(toks[i + 1]?.lower ?? '').some((x) => x.tense === 'participio')) problems.push(`${l.topic}: "${text}"`);
        });
      }
    expect(problems).toEqual([]);
  });
  it('has the reference forms in its tables', () => {
    checkVerbTable(T, (v, p) => R.perfecto(v)[personOf(p)]);
    checkGrid(T, 'table2', (verb, col) => (col === 1 ? R.participle(verb) : null));
  });
});

describe('perfecto-vs-indefinido', () => {
  it('has the reference forms in its table', () => {
    checkGrid('perfecto-vs-indefinido', 'table1', (verb, col) => (col === 1 ? R.conj(verb, 'indefinido')[0] : R.perfecto(verb)[0]));
  });
});

describe('marcadores-temporales', () => {
  it('has yo in the tense of each time word in its table', () => {
    const tense: Record<string, (v: string) => string> = {
      ayer: (v) => R.conj(v, 'indefinido')[0],
      antes: (v) => R.conj(v, 'imperfecto')[0],
      últimamente: (v) => R.perfecto(v)[0],
      normalmente: (v) => R.conj(v, 'presente')[0],
      mañana: (v) => R.conj(v, 'futuro')[0],
    };
    checkVerbTable('marcadores-temporales', (v, word) => tense[word](v));
  });
});

describe('haber-impersonal-tiempos', () => {
  const T = 'haber-impersonal-tiempos';
  it('has hay, había, hubo, and never habían or hubieron', () => {
    says(T, '{e hay} = there is, there are, now');
    says(T, '{b había} = there was: the scene, how it used to be');
    says(T, '{a hubo} = there was: it happened and ended');
    expect(R.formsOf('haber').get('hay')?.[0]).toMatchObject({ tense: 'presente', person: 2 });
    expect([R.conj('haber', 'imperfecto')[2], R.conj('haber', 'indefinido')[2]]).toEqual(['había', 'hubo']);
    says(T, 'There was, there were: never habían or hubieron');
    const l = lesson(T);
    const all = [...words(l).map((x) => x.w.example), ...l.mix.flat().flatMap((w) => [w.word, w.example]), ...diffSides(l), ...l.tables.flatMap(tableForms)];
    expect(all.filter((t) => tokenize(t).some((x) => x.lower === 'habían' || x.lower === 'hubieron'))).toEqual([]);
    checkGrid(T, 'table1', (row, col) => {
      const f = row === 'now' ? 'hay' : row.startsWith('the scene') ? 'había' : 'hubo';
      return col === 1 ? f : `${f} que`;
    });
  });
});

describe('llevar-traer-ir-venir, pedir-preguntar, saber-conocer', () => {
  it('have the reference present in their tables', () => {
    for (const T of ['llevar-traer-ir-venir', 'pedir-preguntar', 'saber-conocer']) checkVerbTable(T, (v, p) => R.conj(v, 'presente')[personOf(p)]);
  });
  it('mark the verb of the colour in the words', () => {
    const VERB_OF: Record<string, Partial<Record<Letter, string[]>>> = {
      'llevar-traer-ir-venir': { e: ['ir', 'llevar'], b: ['venir', 'traer'] },
      'pedir-preguntar': { e: ['pedir'], b: ['preguntar'], c: ['hacer'] },
      'saber-conocer': { e: ['saber'], b: ['conocer'] },
    };
    const problems: string[] = [];
    for (const [T, map] of Object.entries(VERB_OF))
      for (const { w } of words(lesson(T)))
        for (const s of spans(tokenize(w.example))) {
          const us = units(s.toks);
          if (!us.some((u) => u.infos.some((x) => map[s.color]?.includes(baseInf(x.inf))))) problems.push(`${T}: "${w.example}" does not mark ${map[s.color]}`);
        }
    expect(problems).toEqual([]);
  });
  it('change pedir in every person but nosotros and vosotros, and nothing in preguntar', () => {
    says('pedir-preguntar', 'e changes to {s i}, except nosotros and vosotros: p{s i}do, pedimos');
    expect(R.conj('pedir', 'presente').map((f) => f.startsWith('pi'))).toEqual([true, true, true, false, false, true]);
    says('pedir-preguntar', 'Fully regular');
    for (const t of R.TENSES) expect(R.isRegularIn('preguntar', t)).toBe(true);
  });
  it('change only yo of saber and conocer in the present', () => {
    says('saber-conocer', 'saber: {s sé}, conocer: cono{s zc}o');
    for (const v of ['saber', 'conocer']) expect([0, 1, 2, 3, 4, 5].filter((p) => R.conj(v, 'presente')[p] !== plainForm(v, 'presente', p))).toEqual([0]);
  });
  it('puts a before a person after conocer, and none before a place', () => {
    says('saber-conocer', 'A person needs a: {b conozco} a tu madre');
    says('saber-conocer', 'A place does not: {b conozco} Oaxaca');
    const problems: string[] = [];
    for (const { w } of words(lesson('saber-conocer'))) {
      const toks = tokenize(w.example);
      for (const s of spans(toks).filter((x) => x.color === 'b')) {
        const next = toks[s.toks[s.toks.length - 1].i + 1]?.lower;
        if (/person|conocer a/.test(w.word) && next !== 'a') problems.push(`${w.example}: a person needs a`);
        if (/a (city|place)/.test(w.word) && next === 'a') problems.push(`${w.example}: a place takes no a`);
      }
    }
    expect(problems).toEqual([]);
  });
});

describe('verbos-como-gustar', () => {
  const T = 'verbos-como-gustar';
  const PLURAL = new Set(['los', 'las', 'mis', 'tus', 'sus', 'nuestros', 'dos', 'tres', 'unos', 'unas', 'muchos', 'muchas']);
  it('agrees with the thing, not the person', () => {
    says(T, 'One thing, or an activity: encant{e a}, duel{e e}');
    says(T, 'Several things: encant{e an}, duel{e en}');
    says(T, 'o changes to {s ue}: d{s ue}l{e e}, d{s ue}l{e en}');
    expect([R.conj('encantar', 'presente')[2], R.conj('encantar', 'presente')[5], R.conj('doler', 'presente')[2], R.conj('doler', 'presente')[5]]).toEqual(['encanta', 'encantan', 'duele', 'duelen']);
    checkVerbTable(T, (v, p) => `me ${R.conj(v, 'presente')[p === 'one thing' ? 2 : 5]}`);
    checkGrid(T, 'table2', (who, col) => {
      const pron = { 'a mí': 'me', 'a ti': 'te', 'a Ana, a usted': 'le', 'a nosotros': 'nos', 'a ellos, a ustedes': 'les' }[who]!;
      return col === 1 ? pron : `${pron} ${R.conj('doler', 'presente')[2]}`;
    });
  });
  it('marks the él or ellos form after me, te, le, nos, les in the words', () => {
    says(T, '{b me, te, le, nos, les} go before the verb');
    const problems: string[] = [];
    for (const { w } of words(lesson(T))) {
      const toks = tokenize(w.example);
      const plural = toks.some((t) => PLURAL.has(t.lower));
      for (const s of spans(toks)) {
        const v = s.toks[s.toks.length - 1];
        if (!['me', 'te', 'le', 'nos', 'os', 'les'].includes(toks[v.i - 1]?.lower ?? '')) problems.push(`${w.example}: no me, te, le… before "${v.text}"`);
        if (!lex(v.lower).some((x) => x.tense === 'presente' && x.person === (plural ? 5 : 2))) problems.push(`${w.example}: "${v.text}" does not agree with the thing`);
      }
    }
    expect(problems).toEqual([]);
  });
});

describe('verbos-reflexivos', () => {
  const T = 'verbos-reflexivos';
  it('puts me, te, se, nos, os, se before the form, or at the end', () => {
    says(T, '{e me, te, se, nos, os, se} + the normal verb form');
    expect(R.REFLEXIVE_PRONOUNS).toEqual(['me', 'te', 'se', 'nos', 'os', 'se']);
    checkVerbTable(T, (v, p) => `${R.REFLEXIVE_PRONOUNS[personOf(p)]} ${R.conj(v, 'presente')[personOf(p)]}`);
    says(T, 'voy a levantar{e me}');
    expect(R.attachClitics('levantar', ['me'])).toBe('levantarme');
    says(T, 'acostarse changes o to {s ue}: me ac{s ue}sto');
    expect(R.conj('acostarse', 'presente')[0]).toBe('acuesto');
    says(T, 'A group: vosotros {e os} levantáis {:es}, ustedes {e se} levantan {:la}');
  });
  it('marks the pronoun of the person, with the verb of the word', () => {
    const problems: string[] = [];
    for (const { w, g } of words(lesson(T))) {
      const toks = tokenize(w.example);
      for (const s of spans(toks)) {
        if (s.toks.length === 2) {
          const [p, v] = s.toks;
          const ok = lex(v.lower).some((x) => x.tense === 'presente' && R.REFLEXIVE_PRONOUNS[x.person!] === p.lower && baseInf(x.inf) === baseInf(w.word) && (g.title.en !== 'Each other' || x.person! >= 3));
          if (!ok) problems.push(`${w.example}: "${p.text} ${v.text}" is not ${w.word} with its pronoun`);
        } else {
          // the pronoun at the end: it is the person of the verb before (voy → me, está → se)
          const t = s.toks[0];
          const before = units(toks.slice(0, t.i)).pop();
          const person = before?.infos.find((x) => x.tense === 'presente')?.person;
          const ok = person !== undefined && lex(t.lower).some((x) => x.clitics?.[0] === R.REFLEXIVE_PRONOUNS[person] && (x.tense === 'infinitivo' || x.tense === 'gerundio'));
          if (!ok) problems.push(`${w.example}: "${t.text}" does not end in the pronoun of its person`);
        }
      }
    }
    expect(problems).toEqual([]);
  });
});

describe('combinacion-pronombres', () => {
  const T = 'combinacion-pronombres';
  const INDIRECT = ['me', 'te', 'se', 'nos', 'os'];
  const DIRECT = ['lo', 'la', 'los', 'las'];
  it('turns le into se, and joins the pair at the end with an accent', () => {
    says(T, 'le and les become {s se} before lo, la, los, las: {s se} {e lo}');
    for (const d of DIRECT) expect([R.cliticPair('le', d), R.cliticPair('les', d)]).toEqual([`se ${d}`, `se ${d}`]);
    says(T, 'comprár{b te}{e lo}');
    expect(R.attachClitics('comprar', ['te', 'lo'])).toBe('comprártelo');
    checkGrid(T, 'table1', (who, col) => {
      const ind = who === 'to me' ? 'me' : who === 'to you (tú)' ? 'te' : who === 'to us' ? 'nos' : R.cliticPair('le', 'lo').split(' ')[0];
      return `${ind} ${DIRECT[col - 1]}`;
    });
  });
  it('marks a pair, person first, before the verb or at its end, never le lo', () => {
    const problems: string[] = [];
    for (const l of [lesson(T)])
      for (const { w } of words(l)) {
        const toks = tokenize(w.example);
        for (const s of spans(toks)) {
          const ls = s.toks.map((t) => t.lower);
          const pairOk = ls.length === 2 ? INDIRECT.includes(ls[0]) && DIRECT.includes(ls[1]) : lex(ls[0]).some((x) => x.clitics?.length === 2 && (x.tense === 'infinitivo' || x.tense === 'gerundio'));
          if (!pairOk) problems.push(`${w.example}: not a pair of pronouns`);
          if (w.word === 'after the infinitive' && !lex(ls[0]).some((x) => x.tense === 'infinitivo' && x.clitics)) problems.push(`${w.example}: not after an infinitive`);
          if (w.word === 'after -iendo' && !lex(ls[0]).some((x) => x.tense === 'gerundio' && x.clitics)) problems.push(`${w.example}: not after -iendo`);
          if (w.word.startsWith('no +') && toks[s.toks[0].i - 1]?.lower !== 'no') problems.push(`${w.example}: no "no" before the pair`);
        }
      }
    for (const l of LESSONS)
      for (const { w } of words(l)) {
        const toks = tokenize(w.example).map((t) => t.lower);
        toks.forEach((t, i) => (t === 'le' || t === 'les') && DIRECT.includes(toks[i + 1]) && problems.push(`${l.topic}: "${w.example}" has le lo`));
      }
    expect(problems).toEqual([]);
  });
});

describe('comparativos-superlativos', () => {
  const T = 'comparativos-superlativos';
  const NOUN: Record<string, ['m' | 'f', boolean]> = { dinero: ['m', false], agua: ['f', false], libros: ['m', true], personas: ['f', true] };
  it('has the irregular comparatives and -ísimo of the reference', () => {
    says(T, 'Irregular: {s mejor}, {s peor}, and for age {s mayor}, {s menor}');
    says(T, 'Very, very: {a -ísimo}: car{a ísimo}, ri{s qu}{a ísimo}, lar{s gu}{a ísimo}');
    expect(['caro', 'rico', 'largo'].map(R.isimo)).toEqual(['carísimo', 'riquísimo', 'larguísimo']);
    checkGrid(T, 'table1', (row, col) => {
      const adj = row.split(' (')[0];
      const irregular = row.includes('size') ? undefined : R.IRREGULAR_COMPARATIVE[adj];
      if (col === 1) return irregular ?? `más ${adj}`;
      if (col === 2) return irregular ? `el ${irregular}` : `el más ${adj}`;
      return row.includes('(age)') ? '' : R.isimo(adj);
    });
    checkGrid(T, 'table2', (noun) => (NOUN[noun] ? `${R.agree('tanto', ...NOUN[noun])} ${noun} como` : `tan ${noun.split(' ')[0]} como`));
  });
  it('puts más de, menos de before a number, and -ísimo on an adjective, in the words', () => {
    says(T, 'Before a number: {e más de} cien, {e menos de} diez');
    const NUMBERS = new Set(['cien', 'diez', 'treinta', 'dos', 'tres', 'mil', 'veinte']);
    const problems: string[] = [];
    for (const { w } of words(lesson(T))) {
      const toks = tokenize(w.example).map((t) => t.lower);
      toks.forEach((t, i) => (t === 'más' || t === 'menos') && toks[i + 1] === 'de' && !NUMBERS.has(toks[i + 2]) && problems.push(`${w.example}: más de without a number`));
      for (const t of toks) if (/[ií]sim[oa]s?$/u.test(t) && !NON_VERBS.has(t)) problems.push(`${w.example}: "${t}"`);
    }
    expect(problems).toEqual([]);
  });
});

describe('cuantificadores', () => {
  const T = 'cuantificadores';
  it('makes todo, otro, mismo, demasiado agree, bastante add -s, cada stay', () => {
    says(T, 'change like adjectives: {e -o, -a, -os, -as}');
    says(T, 'bastante only adds {e -s}: bastant{e es} amigos');
    says(T, 'cada never changes: cada niño, cada casa');
    says(T, 'gente is singular: demasiad{e a} gente');
    expect(R.agree('demasiado', 'f', false)).toBe('demasiada');
    const KEY: Record<string, string> = { 'all, every': 'todo', other: 'otro', same: 'mismo', 'too much': 'demasiado', 'quite a lot': 'bastante', each: 'cada' };
    const COLS: ['m' | 'f', boolean][] = [['m', false], ['f', false], ['m', true], ['f', true]];
    checkGrid(T, 'table1', (row, col) => (KEY[row] === 'cada' && col > 2 ? '' : R.agree(KEY[row], ...COLS[col - 1])));
  });
  it('agrees with the article after it, and never says un otro, in the words', () => {
    says(T, 'otro without un: otro café, not un otro café');
    const ART: Record<string, string> = { el: 'todo', la: 'toda', los: 'todos', las: 'todas' };
    const problems: string[] = [];
    for (const { w } of [...words(lesson(T)), ...lesson(T).mix.flat().map((x) => ({ w: x }))]) {
      const toks = tokenize(w.example).map((t) => t.lower);
      toks.forEach((t, i) => {
        if (t.startsWith('tod') && ART[toks[i + 1]] && ART[toks[i + 1]] !== t) problems.push(`${w.example}: "${t} ${toks[i + 1]}"`);
        if ((t === 'un' || t === 'una') && toks[i + 1]?.startsWith('otr')) problems.push(`${w.example}: un otro`);
      });
    }
    expect(problems).toEqual([]);
  });
});

describe('diminutivos', () => {
  const T = 'diminutivos';
  it('builds every diminutive of its rules and table like the reference', () => {
    says(T, 'One syllable, check this first: {e -ecito, -ecita}: pan{e ecito}, sol{e ecito}, flor{e ecita}');
    says(T, 'Longer words in -o, -a: drop it, add {e -ito, -ita}: cas{e ita}');
    says(T, 'Longer words in -l: add {e -ito, -ita}: papel{e ito}');
    says(T, 'Longer words in -n, -r, -é: {e -cito, -cita}: cafe{e cito}, camion{e cito}');
    expect(['pan', 'sol', 'flor', 'casa', 'papel', 'café', 'camión'].map((w) => R.diminutive(w))).toEqual(['panecito', 'solecito', 'florecita', 'casita', 'papelito', 'cafecito', 'camioncito']);
    says(T, 'c becomes {s qu}: po{s qu}ito');
    says(T, 'g becomes {s gu}: ami{s gu}ito');
    says(T, 'z becomes {s c}: ta{s c}ita');
    expect(['poco', 'amigo', 'taza'].map((w) => R.diminutive(w))).toEqual(['poquito', 'amiguito', 'tacita']);
    checkVerbTable(T, (_group, base) => R.diminutive(base));
  });
  it('has the regional diminutives of the reference in its differences', () => {
    const d = lesson(T).diff.map((x) => [plainMarkup(x.spain), plainMarkup(x.latam)]);
    expect(d).toContainEqual([`${R.diminutive('gato')}, ${R.diminutive('rato')}`, `${R.diminutive('gato', 'co')}, ${R.diminutive('rato', 'co')}`]);
    expect(d).toContainEqual([`${R.diminutive('pan')}, ${R.diminutive('tren')}`, `${R.diminutive('pan', 'la')}, ${R.diminutive('tren', 'la')}`]);
    expect(d).toContainEqual([R.diminutive('zumo'), R.diminutive('jugo')]);
  });
  it('marks real diminutives, and ahorita with the tense its word says', () => {
    const problems: string[] = [];
    for (const { w } of words(lesson(T))) {
      const toks = tokenize(w.example);
      for (const s of spans(toks)) for (const t of s.toks) if (/(it|ic)[oa]s?$/.test(t.lower) && !NON_VERBS.has(t.lower)) problems.push(`${w.example}: "${t.text}" is no diminutive`);
      const us = units(toks);
      if (w.word.endsWith('+ present') && !us.some((u) => u.kinds.has('presente'))) problems.push(`${w.example}: no present`);
      if (w.word.endsWith('+ past') && !us.some((u) => u.kinds.has('indefinido'))) problems.push(`${w.example}: no past`);
    }
    expect(problems).toEqual([]);
  });
});

describe('indefinidos', () => {
  const T = 'indefinidos';
  it('shortens alguno, ninguno only before a masculine noun', () => {
    says(T, 'Before a masculine noun, short: {e algún} día, {a ningún} problema');
    says(T, 'Before a feminine noun: {e alguna} pregunta, {a ninguna} mesa');
    says(T, 'Without the noun, long: no tengo {a ninguno}');
    expect([R.indefinite('alguno', 'm', true), R.indefinite('ninguno', 'm', true), R.indefinite('alguno', 'f', true), R.indefinite('ninguno', 'm', false)]).toEqual(['algún', 'ningún', 'alguna', 'ninguno']);
    checkGrid(T, 'table1', (row, col) => {
      const w = col === 1 ? 'alguno' : 'ninguno';
      if (row === 'a thing') return col === 1 ? 'algo' : 'nada';
      if (row === 'a person') return col === 1 ? 'alguien' : 'nadie';
      return R.indefinite(w, row.includes('(f.)') || row.includes('(mesa)') ? 'f' : 'm', row.startsWith('+'));
    });
  });
  // the a before a person (no conozco a nadie) is checked in every sentence, with the mistakes any sentence can make
  it('puts no before the verb when the negative word comes after it', () => {
    says(T, 'After the verb: {a no} quiero {a nada}, {a no} vino {a nadie}');
    says(T, 'Before the verb, no disappears: {a nadie} vino');
    const NEG = new Set(['nada', 'nadie', 'ningún', 'ninguna', 'ninguno']);
    const problems: string[] = [];
    const texts = [...words(lesson(T)).map((x) => x.w.example), ...lesson(T).mix.flat().map((w) => w.example)];
    for (const text of texts) {
      const toks = tokenize(text).map((t) => t.lower);
      toks.forEach((t, i) => {
        if (!NEG.has(t)) return;
        // a negative word after the verb needs no, or another negative word, before the verb (nadie sabe nada)
        if (i > 0 && !toks.slice(0, i).some((x) => x === 'no' || x === 'nunca' || x === 'tampoco' || NEG.has(x))) problems.push(`${text}: no "no" before "${t}"`);
        if (i === 0 && toks[1] === 'no') problems.push(`${text}: "no" after "${t}"`);
      });
      for (const m of plainMarkup(text).matchAll(/\b(algún|ningún)(?=\s*[.,!?¿¡]|$)/gu)) problems.push(`${text}: "${m[1]}" without a noun`);
      for (const m of plainMarkup(text).matchAll(/\b(alguno|ninguno)\s+(\p{L}+)/gu)) if (!['en', 'de', 'y', 'que'].includes(m[2])) problems.push(`${text}: "${m[1]}" before a noun`);
    }
    expect(problems).toEqual([]);
  });
});

describe('numerales-ordinales', () => {
  const T = 'numerales-ordinales';
  it('shortens primero and tercero only right before a masculine noun', () => {
    says(T, 'primero, tercero lose the -o right before a masculine noun: el {s primer} día, el {s tercer} piso');
    expect([1, 2, 3].map(R.ordinalBeforeMasculine)).toEqual(['primer', 'segundo', 'tercer']);
    checkGrid(T, 'table1', (row, col) => {
      const n = parseInt(row, 10);
      return col === 1 ? R.ORDINALS[n - 1] : col === 2 ? R.agree(R.ORDINALS[n - 1], 'f', false) : R.ordinalBeforeMasculine(n);
    });
    const problems: string[] = [];
    for (const { w } of words(lesson(T))) {
      const toks = tokenize(w.example).map((t) => t.lower);
      toks.forEach((t, i) => {
        if ((t === 'primer' || t === 'tercer') && (!toks[i + 1] || ['de', 'en', 'y'].includes(toks[i + 1]))) problems.push(`${w.example}: "${t}" without its noun`);
        if ((t === 'primero' || t === 'tercero') && ['día', 'piso', 'año', 'lugar'].includes(toks[i + 1])) problems.push(`${w.example}: "${t} ${toks[i + 1]}"`);
      });
    }
    expect(problems).toEqual([]);
  });
});

describe('por-para', () => {
  it('marks para in the para words and por in the por words', () => {
    const problems: string[] = [];
    for (const g of lesson('por-para').words) {
      const want = g.color === 'e' ? 'para' : 'por';
      for (const w of g.items) for (const s of spans(tokenize(w.example))) if (s.toks.map((t) => t.lower).join(' ') !== want) problems.push(`${w.example}: not ${want}`);
    }
    const t = lesson('por-para').tables[0];
    for (const row of t.rows ?? [])
      for (const c of row)
        if ('form' in c) for (const s of spans(tokenize(c.form))) if (s.toks[0].lower !== (s.color === 'e' ? 'para' : 'por')) problems.push(`table: ${c.form}`);
    expect(problems).toEqual([]);
  });
});

describe('pronombres-preposicion', () => {
  const T = 'pronombres-preposicion';
  it('has mí, ti, conmigo, contigo and yo, tú after entre where the reference has them', () => {
    says(T, 'After para, sin, de, a, en: {e mí}, {e ti}');
    for (const p of ['para', 'sin', 'de', 'a', 'en']) expect([R.afterPreposition(p, 'yo'), R.afterPreposition(p, 'tú'), R.afterPreposition(p, 'él')]).toEqual(['mí', 'ti', 'él']);
    says(T, 'After con, one word: {e conmigo}, {e contigo}');
    says(T, 'After entre, según, excepto, salvo: {s yo}, {s tú}');
    for (const p of ['entre', 'según', 'excepto', 'salvo']) expect(R.afterPreposition(p, 'yo')).toBe('yo');
    checkGrid(T, 'table1', (who, col) => R.afterPreposition(['para', 'con', 'entre'][col - 1], who as 'yo'));
  });
  it('marks the pronoun its group teaches, after its preposition', () => {
    const problems: string[] = [];
    for (const g of lesson(T).words)
      for (const w of g.items) {
        const toks = tokenize(w.example);
        for (const s of spans(toks)) {
          const text = s.toks.map((t) => t.lower).join(' ');
          const prev = toks[s.toks[0].i - 1]?.lower ?? '';
          if (g.title.en === 'mí, ti' && !(['mí', 'ti'].includes(text) && ['para', 'sin', 'de', 'a', 'en', 'por'].includes(prev)))
            problems.push(`${w.example}: "${text}" is not mí or ti after para, sin, de…`);
          if (g.title.en === 'conmigo, contigo' && !['conmigo', 'contigo'].includes(text) && plainMarkup(w.word).toLowerCase() !== text)
            problems.push(`${w.example}: "${text}"`);
          if (g.title.en === 'yo, tú' && !(['yo', 'tú'].includes(text) && (R.YO_TU_PREPOSITIONS.has(prev) || (prev === 'y' && toks.some((t) => t.lower === 'entre')))))
            problems.push(`${w.example}: "${text}" is not yo or tú after entre, según…`);
        }
      }
    for (const l of LESSONS)
      for (const text of words(l).map((x) => x.w.example))
        if (WRONG_AFTER_PREPOSITION.test(plainMarkup(text))) problems.push(`${l.topic}: "${text}"`);
    expect(problems).toEqual([]);
  });
});

// ---- the older page format: Preterite or imperfect? -----------------------------------------------------------------------

describe('indefinido-imperfecto', () => {
  interface Page {
    page: {
      words: { tense: 0 | 1; words: { word: string; example: string }[] }[];
      example: { parts: { text: string; tense?: 0 | 1 }[] };
      change: { verb: string; preterite: string; imperfect: string }[];
    };
  }
  const p = (FILES.find((f) => f.topic === 'indefinido-imperfecto') as unknown as Page).page;
  const TENSE = ['indefinido', 'imperfecto'] as const;
  it('marks the tense of each group in its words, and uses each word', () => {
    const problems: string[] = [];
    for (const g of p.words)
      for (const w of g.words) {
        const marked = [...w.example.matchAll(/\*([^*]+)\*/g)].map((m) => m[1]);
        if (!marked.length) problems.push(`${w.example}: nothing marked`);
        for (const m of marked) if (!units(tokenize(m)).some((u) => u.kinds.has(TENSE[g.tense]))) problems.push(`${w.example}: "${m}" is not ${TENSE[g.tense]}`);
        if (!wordInExample(w.word, w.example.replace(/\*/g, ''))) problems.push(`${w.word}: not in "${w.example}"`);
      }
    for (const part of p.example.parts) if (part.tense !== undefined && !units(tokenize(part.text)).some((u) => u.kinds.has(TENSE[part.tense!]))) problems.push(part.text);
    expect(problems).toEqual([]);
  });
  it('has the reference yo form of each verb whose meaning changes', () => {
    for (const c of p.change) {
      const [neg, verb, que] = [c.verb.startsWith('no ') ? 'no ' : '', c.verb.replace(/^no /, '').replace(/ que$/, ''), c.verb.endsWith(' que') ? ' que' : ''];
      const person = verb === 'haber' ? 2 : 0; // hubo, había: there was
      expect([c.preterite, c.imperfect]).toEqual([`${neg}${R.conj(verb, 'indefinido')[person]}${que}`, `${neg}${R.conj(verb, 'imperfecto')[person]}${que}`]);
    }
  });
});
