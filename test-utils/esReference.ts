// An independent reference of Spanish forms, for checking the A2 lessons in data/grammar/practice/es (the test
// lib/grammar/__tests__/esLessonTruth.test.ts). It knows nothing about the lesson files: the verb forms follow the
// conjugation models of the RAE (amar, temer, partir and the irregular models of the Nueva gramática), the other
// forms the rules of the RAE's Ortografía (2010) and Diccionario panhispánico de dudas. When this file was written
// (2026-12-18), the forms of the verbs listed in SPECS and of the regular models were checked against Fred Jehle's
// Spanish verb database (all tenses, all persons). A verb not in SPECS is conjugated as regular, so a lesson that uses a
// new irregular verb needs it added here first. lib/grammar/__tests__/esReference.test.ts keeps fixed spot checks.
//
// Persons are always the six of the RAE: yo, tú, él/ella/usted, nosotros, vosotros, ellos/ellas/ustedes.

export type Tense = 'presente' | 'indefinido' | 'imperfecto' | 'futuro' | 'subjuntivo';
export type Six = readonly [string, string, string, string, string, string];
export const TENSES: readonly Tense[] = ['presente', 'indefinido', 'imperfecto', 'futuro', 'subjuntivo'];

type Cls = 'ar' | 'er' | 'ir';

interface Spec {
  /** Stem change of the stressed stem: e → ie, o/u → ue, e → i (pedir). */
  change?: 'ie' | 'ue' | 'i';
  /** An irregular yo stem of the presente, used by the whole subjuntivo too (teng-, conozc-). */
  yo?: string;
  /** A strong preterite stem (tuv-, hic-): endings e, iste, o, imos, isteis, ieron (eron after j). */
  pret?: string;
  /** The future stem, if it is not the infinitive (tendr-). */
  fut?: string;
  part?: string;
  ger?: string;
  /** The tú command, if it is not the él/ella presente. */
  tu?: string;
  /** Whole tenses written out. */
  forms?: Partial<Record<Tense, Six>>;
}

const END: Record<Cls, Record<Exclude<Tense, 'futuro'>, Six>> = {
  ar: {
    presente: ['o', 'as', 'a', 'amos', 'áis', 'an'],
    indefinido: ['é', 'aste', 'ó', 'amos', 'asteis', 'aron'],
    imperfecto: ['aba', 'abas', 'aba', 'ábamos', 'abais', 'aban'],
    subjuntivo: ['e', 'es', 'e', 'emos', 'éis', 'en'],
  },
  er: {
    presente: ['o', 'es', 'e', 'emos', 'éis', 'en'],
    indefinido: ['í', 'iste', 'ió', 'imos', 'isteis', 'ieron'],
    imperfecto: ['ía', 'ías', 'ía', 'íamos', 'íais', 'ían'],
    subjuntivo: ['a', 'as', 'a', 'amos', 'áis', 'an'],
  },
  ir: {
    presente: ['o', 'es', 'e', 'imos', 'ís', 'en'],
    indefinido: ['í', 'iste', 'ió', 'imos', 'isteis', 'ieron'],
    imperfecto: ['ía', 'ías', 'ía', 'íamos', 'íais', 'ían'],
    subjuntivo: ['a', 'as', 'a', 'amos', 'áis', 'an'],
  },
};
export const FUTURE_ENDINGS: Six = ['é', 'ás', 'á', 'emos', 'éis', 'án'];
export const STRONG_PRETERITE_ENDINGS: Six = ['e', 'iste', 'o', 'imos', 'isteis', 'ieron'];
/** The regular endings of a class and tense (the RAE models amar, temer, partir). */
export const endings = (cls: Cls, tense: Tense): Six => (tense === 'futuro' ? FUTURE_ENDINGS : END[cls][tense]);

/** The verbs that are not fully regular, with what is irregular in them. Every other verb is conjugated regularly. */
const SPECS: Record<string, Spec> = {
  ser: {
    part: 'sido',
    tu: 'sé',
    forms: {
      presente: ['soy', 'eres', 'es', 'somos', 'sois', 'son'],
      indefinido: ['fui', 'fuiste', 'fue', 'fuimos', 'fuisteis', 'fueron'],
      imperfecto: ['era', 'eras', 'era', 'éramos', 'erais', 'eran'],
      subjuntivo: ['sea', 'seas', 'sea', 'seamos', 'seáis', 'sean'],
    },
  },
  ir: {
    ger: 'yendo',
    tu: 've',
    forms: {
      presente: ['voy', 'vas', 'va', 'vamos', 'vais', 'van'],
      indefinido: ['fui', 'fuiste', 'fue', 'fuimos', 'fuisteis', 'fueron'],
      imperfecto: ['iba', 'ibas', 'iba', 'íbamos', 'ibais', 'iban'],
      subjuntivo: ['vaya', 'vayas', 'vaya', 'vayamos', 'vayáis', 'vayan'],
    },
  },
  estar: {
    pret: 'estuv',
    forms: {
      presente: ['estoy', 'estás', 'está', 'estamos', 'estáis', 'están'],
      subjuntivo: ['esté', 'estés', 'esté', 'estemos', 'estéis', 'estén'],
    },
  },
  dar: {
    forms: {
      presente: ['doy', 'das', 'da', 'damos', 'dais', 'dan'],
      indefinido: ['di', 'diste', 'dio', 'dimos', 'disteis', 'dieron'],
      subjuntivo: ['dé', 'des', 'dé', 'demos', 'deis', 'den'],
    },
  },
  ver: {
    part: 'visto',
    forms: {
      presente: ['veo', 'ves', 've', 'vemos', 'veis', 'ven'],
      indefinido: ['vi', 'viste', 'vio', 'vimos', 'visteis', 'vieron'],
      imperfecto: ['veía', 'veías', 'veía', 'veíamos', 'veíais', 'veían'],
      subjuntivo: ['vea', 'veas', 'vea', 'veamos', 'veáis', 'vean'],
    },
  },
  haber: {
    pret: 'hub',
    fut: 'habr',
    forms: {
      presente: ['he', 'has', 'ha', 'hemos', 'habéis', 'han'],
      subjuntivo: ['haya', 'hayas', 'haya', 'hayamos', 'hayáis', 'hayan'],
    },
  },
  saber: {
    pret: 'sup',
    fut: 'sabr',
    forms: {
      presente: ['sé', 'sabes', 'sabe', 'sabemos', 'sabéis', 'saben'],
      subjuntivo: ['sepa', 'sepas', 'sepa', 'sepamos', 'sepáis', 'sepan'],
    },
  },
  oír: {
    yo: 'oig',
    fut: 'oir',
    forms: { presente: ['oigo', 'oyes', 'oye', 'oímos', 'oís', 'oyen'] },
  },
  hacer: { yo: 'hag', pret: 'hic', fut: 'har', part: 'hecho', tu: 'haz' },
  deshacer: { yo: 'deshag', pret: 'deshic', fut: 'deshar', part: 'deshecho', tu: 'deshaz' },
  decir: { change: 'i', yo: 'dig', pret: 'dij', fut: 'dir', part: 'dicho', ger: 'diciendo', tu: 'di' },
  tener: { change: 'ie', yo: 'teng', pret: 'tuv', fut: 'tendr', tu: 'ten' },
  mantener: { change: 'ie', yo: 'manteng', pret: 'mantuv', fut: 'mantendr', tu: 'mantén' },
  venir: { change: 'ie', yo: 'veng', pret: 'vin', fut: 'vendr', ger: 'viniendo', tu: 'ven' },
  poner: { yo: 'pong', pret: 'pus', fut: 'pondr', part: 'puesto', tu: 'pon' },
  salir: { yo: 'salg', fut: 'saldr', tu: 'sal' },
  poder: { change: 'ue', pret: 'pud', fut: 'podr', ger: 'pudiendo' },
  querer: { change: 'ie', pret: 'quis', fut: 'querr' },
  traer: { yo: 'traig', pret: 'traj' },
  caer: { yo: 'caig' },
  andar: { pret: 'anduv' },
  pedir: { change: 'i' },
  despedir: { change: 'i' },
  servir: { change: 'i' },
  seguir: { change: 'i' },
  vestir: { change: 'i' },
  repetir: { change: 'i' },
  sentir: { change: 'ie' },
  preferir: { change: 'ie' },
  divertir: { change: 'ie' },
  dormir: { change: 'ue' },
  morir: { change: 'ue', part: 'muerto' },
  pensar: { change: 'ie' },
  cerrar: { change: 'ie' },
  empezar: { change: 'ie' },
  comenzar: { change: 'ie' },
  sentar: { change: 'ie' },
  despertar: { change: 'ie' },
  entender: { change: 'ie' },
  perder: { change: 'ie' },
  llover: { change: 'ue' },
  volver: { change: 'ue', part: 'vuelto' },
  devolver: { change: 'ue', part: 'devuelto' },
  doler: { change: 'ue' },
  mover: { change: 'ue' },
  acostar: { change: 'ue' },
  contar: { change: 'ue' },
  costar: { change: 'ue' },
  encontrar: { change: 'ue' },
  probar: { change: 'ue' },
  aprobar: { change: 'ue' },
  recordar: { change: 'ue' },
  sonar: { change: 'ue' },
  soñar: { change: 'ue' },
  volar: { change: 'ue' },
  almorzar: { change: 'ue' },
  jugar: { change: 'ue' },
  abrir: { part: 'abierto' },
  cubrir: { part: 'cubierto' },
  escribir: { part: 'escrito' },
  romper: { part: 'roto' },
  resolver: { change: 'ue', part: 'resuelto' },
};

/** The verbs this reference knows to be irregular (every other verb is conjugated by the regular models). */
export const IRREGULAR_VERBS: readonly string[] = Object.keys(SPECS);

const VOWEL_STEM = /[aeo]$/; // leer, creer, caer, oír, traer: the i of the ending meets a vowel

export function clsOf(inf: string): Cls {
  const end = inf.replace('í', 'i').slice(-2);
  if (end !== 'ar' && end !== 'er' && end !== 'ir') throw new Error(`not an infinitive: ${inf}`);
  return end;
}
const stemOf = (inf: string): string => inf.slice(0, -2);
const strip = (s: string): string => s.normalize('NFD').replace(/[\u0300-\u0301]/g, '').normalize('NFC');

/** The spelling that keeps the sound of the stem before an ending (the RAE's orthographic changes). */
function join(cls: Cls, stem: string, ending: string): string {
  const e0 = ending[0] ?? '';
  const front = /[eé]/.test(e0);
  const back = /[aáoó]/.test(e0);
  if (cls === 'ar' && front) {
    if (stem.endsWith('c')) return stem.slice(0, -1) + 'qu' + ending;
    if (stem.endsWith('g')) return stem + 'u' + ending;
    if (stem.endsWith('z')) return stem.slice(0, -1) + 'c' + ending;
  }
  if (cls !== 'ar' && back) {
    if (stem.endsWith('gu')) return stem.slice(0, -1) + ending; // seguir: sigo
    if (stem.endsWith('g')) return stem.slice(0, -1) + 'j' + ending; // coger: cojo
  }
  return stem + ending;
}

/** The stem with its last e or o (u for jugar) changed, as the stressed forms change it. */
function changeStem(stem: string, to: string): string {
  for (let i = stem.length - 1; i >= 0; i--) {
    const c = stem[i];
    // the u of gu, qu is only spelling (seguir); a real u changes only in jugar
    if (c === 'e' || c === 'o' || (c === 'u' && !(i > 0 && 'gq'.includes(stem[i - 1])))) return stem.slice(0, i) + to + stem.slice(i + 1);
  }
  throw new Error(`no vowel to change in ${stem}`);
}

const STRESSED = [0, 1, 2, 5]; // the persons where the presente stem is stressed

function baseOf(inf: string): string {
  return inf.endsWith('se') ? inf.slice(0, -2) : inf;
}

function specOf(inf: string): Spec {
  return SPECS[inf] ?? SPECS[baseOf(inf)] ?? {};
}

function build(inf0: string, tense: Tense): Six {
  const inf = baseOf(inf0);
  const spec = specOf(inf);
  if (spec.forms?.[tense]) return spec.forms[tense]!;
  const cls = clsOf(inf);
  const s0 = strip(stemOf(inf));
  const out: string[] = [];
  if (tense === 'futuro') {
    const fs = spec.fut ?? inf;
    return FUTURE_ENDINGS.map((e) => fs + e) as unknown as Six;
  }
  const pret = spec.pret ?? (/ducir$/.test(inf) ? s0.slice(0, -1) + 'j' : undefined); // conducir: conduje
  if (tense === 'indefinido' && pret) {
    const ps = pret;
    return STRONG_PRETERITE_ENDINGS.map((e, p) => {
      if (p === 2 && ps.endsWith('c')) return ps.slice(0, -1) + 'zo'; // hizo
      if (p === 5 && ps.endsWith('j')) return ps + 'eron'; // dijeron, trajeron
      return ps + e;
    }) as unknown as Six;
  }
  const ends = END[cls][tense];
  // -cer, -cir after a vowel: conozco, parezco (hacer, decir have their own yo stem)
  const yo = spec.yo ?? (/[aeiou]c(er|ir)$/.test(inf) ? s0.slice(0, -1) + 'zc' : undefined);
  for (let p = 0; p < 6; p++) {
    let stem = s0;
    let ending = ends[p];
    const ch = spec.change;
    if ((tense === 'presente' && p === 0 && yo) || (tense === 'subjuntivo' && yo)) {
      out.push(yo + ending); // an irregular yo stem is written as it is: tengo, tenga
      continue;
    }
    if (tense === 'presente') {
      if (ch && STRESSED.includes(p)) stem = changeStem(s0, ch);
    } else if (tense === 'subjuntivo') {
      if (ch === 'i') stem = changeStem(s0, 'i');
      else if (ch && STRESSED.includes(p)) stem = changeStem(s0, ch);
      else if (ch && cls === 'ir' && (p === 3 || p === 4)) stem = changeStem(s0, ch === 'ie' ? 'i' : 'u');
    } else if (tense === 'indefinido') {
      if (ch && cls === 'ir' && (p === 2 || p === 5)) stem = changeStem(s0, ch === 'ue' ? 'u' : 'i');
      if (cls !== 'ar' && VOWEL_STEM.test(stem)) {
        if (p === 2) ending = 'yó';
        else if (p === 5) ending = 'yeron';
        else if (p !== 0) ending = 'í' + ending.slice(1); // leíste, leímos, leísteis
      }
    }
    out.push(join(cls, stem, ending));
  }
  return out as unknown as Six;
}

/** The six forms of a tense. A reflexive infinitive (levantarse) gives the plain verb forms, without me, te, se. */
export function conj(inf: string, tense: Tense): Six {
  return build(inf, tense);
}

export function participle(inf0: string): string {
  const inf = baseOf(inf0);
  const spec = specOf(inf);
  if (spec.part) return spec.part;
  const cls = clsOf(inf);
  const s0 = strip(stemOf(inf));
  if (cls === 'ar') return s0 + 'ado';
  return s0 + (VOWEL_STEM.test(s0) ? 'ído' : 'ido');
}

export function gerund(inf0: string): string {
  const inf = baseOf(inf0);
  const spec = specOf(inf);
  if (spec.ger) return spec.ger;
  const cls = clsOf(inf);
  let s0 = strip(stemOf(inf));
  if (cls === 'ar') return s0 + 'ando';
  if (cls === 'ir' && spec.change) s0 = changeStem(s0, spec.change === 'ue' ? 'u' : 'i');
  if (VOWEL_STEM.test(s0)) return s0 + 'yendo';
  return join(cls, s0, 'iendo');
}

/** he, has, ha… + participle. */
export function perfecto(inf: string): Six {
  const part = participle(inf);
  return conj('haber', 'presente').map((h) => `${h} ${part}`) as unknown as Six;
}

export type ImpPerson = 'tú' | 'usted' | 'nosotros' | 'vosotros' | 'ustedes';
export const IMP_PERSONS: readonly ImpPerson[] = ['tú', 'usted', 'nosotros', 'vosotros', 'ustedes'];

/** The affirmative command (without pronouns). */
export function imperative(inf0: string, who: ImpPerson): string {
  const inf = baseOf(inf0);
  const subj = conj(inf, 'subjuntivo');
  switch (who) {
    case 'tú':
      return specOf(inf).tu ?? conj(inf, 'presente')[2];
    case 'vosotros':
      return inf.slice(0, -1) + 'd'; // hablad, id, oíd
    case 'nosotros':
      return inf === 'ir' ? 'vamos' : subj[3];
    case 'usted':
      return subj[2];
    case 'ustedes':
      return subj[5];
  }
}

/** The negative command: no + the subjuntivo. */
export function negImperative(inf: string, who: ImpPerson): string {
  const subj = conj(inf, 'subjuntivo');
  const i = { tú: 1, usted: 2, nosotros: 3, vosotros: 4, ustedes: 5 }[who];
  return `no ${subj[i]}`;
}

/** Argentina and parts of Colombia: the vos forms. */
export function vosPresent(inf0: string): string {
  const inf = baseOf(inf0);
  if (inf === 'ser') return 'sos';
  if (inf === 'ir') return 'vas';
  if (inf === 'haber') return 'has';
  const cls = clsOf(inf);
  const s0 = strip(stemOf(inf));
  return oneSyllablePlain(s0 + { ar: 'ás', er: 'és', ir: 'ís' }[cls]);
}
export function vosImperative(inf0: string): string {
  const inf = baseOf(inf0);
  if (inf === 'ir') return 'andá';
  const s = strip(inf).slice(0, -1);
  return oneSyllablePlain(s.slice(0, -1) + ({ a: 'á', e: 'é', i: 'í' } as Record<string, string>)[s.slice(-1)]);
}
/** A word of one syllable takes no written accent (das, ves, da, ve), except sé, which keeps it apart from se. An accent that splits
 * two vowels makes two syllables, so it stays (oís, oí). */
const oneSyllablePlain = (w: string): string => (w !== 'sé' && nuclei(w).length === 1 ? strip(w) : w);

/** Every form of the verb, with what it is. Reflexive infinitives give the forms with their pronoun too. */
export interface FormInfo {
  inf: string;
  tense: Tense | 'perfecto' | 'imperativo' | 'infinitivo' | 'gerundio' | 'participio';
  person?: number;
  imp?: ImpPerson;
}

export const REFLEXIVE_PRONOUNS: Six = ['me', 'te', 'se', 'nos', 'os', 'se'];

export function formsOf(inf: string): Map<string, FormInfo[]> {
  const out = new Map<string, FormInfo[]>();
  const add = (form: string, info: FormInfo) => {
    const k = form.toLowerCase();
    const list = out.get(k) ?? [];
    list.push(info);
    out.set(k, list);
  };
  for (const t of TENSES) conj(inf, t).forEach((f, p) => add(f, { inf, tense: t, person: p }));
  perfecto(inf).forEach((f, p) => add(f, { inf, tense: 'perfecto', person: p }));
  for (const who of IMP_PERSONS) add(imperative(inf, who), { inf, tense: 'imperativo', imp: who });
  if (baseOf(inf) === 'haber') add('hay', { inf, tense: 'presente', person: 2 }); // impersonal: hay, not ha
  add(baseOf(inf), { inf, tense: 'infinitivo' });
  add(gerund(inf), { inf, tense: 'gerundio' });
  add(participle(inf), { inf, tense: 'participio' });
  return out;
}

/** A verb with no irregular form at all in the tense (the lesson "regular preterite" asks for this). */
export function isRegularIn(inf0: string, tense: Tense): boolean {
  const inf = baseOf(inf0);
  const cls = clsOf(inf);
  const s0 = strip(stemOf(inf));
  const regular = endings(cls, tense).map((e) => (tense === 'futuro' ? inf + e : s0 + e));
  return conj(inf, tense).every((f, p) => f === regular[p]);
}

// ---- accents and pronouns at the end of a word --------------------------------------------------------------

const STRONG = 'aeoáéóíú'; // a stressed (accented) i or u stands alone too
const ACCENTED = 'áéíóú';
const ADD_ACCENT: Record<string, string> = { a: 'á', e: 'é', i: 'í', o: 'ó', u: 'ú' };

/** The vowel nuclei (syllables) of a word, as [start, end) index pairs. qu, gu before e/i: the u is silent. */
function nuclei(word: string): [number, number][] {
  const w = word.toLowerCase();
  const out: [number, number][] = [];
  let i = 0;
  while (i < w.length) {
    const isV = (k: number) => 'aeiouáéíóúü'.includes(w[k]) && !(w[k] === 'u' && (w[k - 1] === 'q' || w[k - 1] === 'g') && 'eéií'.includes(w[k + 1] ?? ''));
    if (!isV(i)) {
      i++;
      continue;
    }
    let j = i + 1;
    while (j < w.length && isV(j)) j++;
    // split the vowel group [i, j) into syllable nuclei: two strong vowels, or a stressed weak one, are a hiatus
    let start = i;
    for (let k = i + 1; k < j; k++) {
      const a = w[k - 1];
      const b = w[k];
      const hiatus = (STRONG.includes(a) && STRONG.includes(b)) || 'íú'.includes(a) || 'íú'.includes(b);
      if (hiatus) {
        out.push([start, k]);
        start = k;
      }
    }
    out.push([start, j]);
    i = j;
  }
  return out;
}

/** The index of the stressed nucleus, by the written accent or the RAE's default rules. */
function stressed(word: string): number {
  const ns = nuclei(word);
  const acc = ns.findIndex(([a, b]) => [...word.slice(a, b)].some((c) => ACCENTED.includes(c)));
  if (acc >= 0) return acc;
  if (ns.length < 2) return ns.length - 1;
  return /[aeiouns]$/i.test(word) ? ns.length - 2 : ns.length - 1;
}

/** The word written with the accent its stress needs (the stress given as a nucleus index). */
function withStress(plain: string, at: number): string {
  const ns = nuclei(plain);
  const byDefault = ns.length < 2 ? ns.length - 1 : /[aeiouns]$/.test(plain) ? ns.length - 2 : ns.length - 1;
  if (at === byDefault) return plain;
  const [a, b] = ns[at];
  const seg = plain.slice(a, b);
  if ([...seg].some((c) => ACCENTED.includes(c))) return plain;
  let k = [...seg].findIndex((c) => 'aeo'.includes(c));
  if (k < 0) k = seg.length - 1;
  return plain.slice(0, a + k) + ADD_ACCENT[seg[k]] + plain.slice(a + k + 1);
}

/** A command, infinitive or gerund with its pronouns at the end, with the accent the stress needs: dímelo. */
export function attachClitics(base0: string, clitics: readonly string[]): string {
  // vosotros + os: the -d drops (sentaos), except in idos; -id gives -íos (vestíos)
  // nosotros + nos or se: the -s drops (sentémonos, vámonos, digámoselo)
  let base = base0;
  if (clitics[0] === 'os' && base0.endsWith('d') && base0 !== 'id') base = base0.endsWith('id') ? base0.slice(0, -2) + 'í' : base0.slice(0, -1);
  if ((clitics[0] === 'nos' || clitics[0] === 'se') && base0.endsWith('mos')) base = base0.slice(0, -1);
  const at = stressed(base0); // the stress of sentad stays on -ta- in sentaos
  // an í or ú next to another vowel keeps its accent (oíd → oíos, reír → reírse): it marks a syllable of its own
  const full = base + clitics.join('');
  const plain = [...full].map((c, i) => ('íú'.includes(c) && /[aeiouáéó]/.test((full[i - 1] ?? '') + (full[i + 1] ?? '')) ? c : strip(c))).join('');
  if (at >= nuclei(plain).length) throw new Error(`attachClitics: no stress for ${base0} + ${clitics.join(' ')}`);
  return withStress(plain, at);
}

export const CLITICS = ['me', 'te', 'se', 'nos', 'os', 'lo', 'la', 'los', 'las', 'le', 'les'] as const;

/** The pronouns at the end of a word, or null when it ends in none: dímelo → { base 'dí…', clitics [me, lo] }. */
export function splitClitics(word: string, bases: readonly string[]): { base: string; clitics: string[] } | null {
  for (const base of bases) {
    const b = strip(base).toLowerCase();
    const w = strip(word).toLowerCase();
    if (!w.startsWith(b) || w === b) continue;
    let rest = w.slice(b.length);
    const clitics: string[] = [];
    while (rest) {
      const c = [...CLITICS].sort((x, y) => y.length - x.length).find((x) => rest.startsWith(x));
      if (!c) break;
      clitics.push(c);
      rest = rest.slice(c.length);
    }
    // a nosotros command loses its -s before nos and se (sentémonos): pass the base without it
    if (rest === '' && clitics.length > 0) return { base, clitics };
  }
  return null;
}

/** The indirect pronoun before lo, la, los, las: le and les become se (DPD, "se"). */
export function cliticPair(indirect: string, direct: string): string {
  const i = indirect === 'le' || indirect === 'les' ? 'se' : indirect;
  return `${i} ${direct}`;
}

// ---- nouns, adjectives, numbers ------------------------------------------------------------------------------

const FEMININE_CONSONANT = new Set(['flor', 'luz', 'mujer', 'piel', 'sal', 'miel', 'voz', 'nariz', 'red', 'pared']);

/**
 * The diminutive in -ito (-cito, -ecito), the rules of the Nueva gramática (§ 9.4). la: the Latin American -cito of one
 * syllable (pancito). co: the -ico of Colombia (and Costa Rica, Venezuela) after a t (gatico, ratico).
 */
export function diminutive(word: string, variant: 'es' | 'la' | 'co' = 'es'): string {
  if (variant === 'co') return diminutive(word).replace(/(t)it([oa])$/, '$1ic$2');
  const plain = strip(word);
  const syllables = nuclei(word).length;
  // outside the patterns the A2 lesson teaches (pie, madre, chocolate, lápiz) the forms vary: give none rather than a wrong one
  // nor where Spain and America differ: pueblecito or pueblito (ie, ue in the first of two syllables), manita or manito
  const regional = syllables === 2 && /^[^aeiou]*(ie|ue)/.test(plain) && /[oa]$/.test(plain);
  if ((syllables === 1 && /[aeiou]$/.test(plain)) || (syllables > 1 && /[^aeoélnr]$/.test(plain)) || (syllables > 1 && /[^é]$/.test(word) && /e$/.test(plain)) || regional || plain === 'mano')
    throw new Error(`diminutive: the reference does not know the diminutive of ${word}`);
  if (/gu[ao]$/.test(plain)) return plain.slice(0, -2) + 'ü' + (/a$/.test(plain) ? 'ita' : 'ito'); // agua: agüita
  const fem = /a$/.test(plain) || FEMININE_CONSONANT.has(plain);
  const ito = fem ? 'ita' : 'ito';
  const soft = (stem: string) => stem.replace(/c$/, 'qu').replace(/g$/, 'gu').replace(/z$/, 'c');
  if (syllables === 1) {
    const stem = soft(plain);
    if (variant === 'la' && /[nr]$/.test(plain)) return stem + 'c' + ito;
    return stem + 'ec' + ito;
  }
  if (/[nr]$/.test(plain) || /é$/.test(word)) return plain + 'c' + ito;
  if (/[oa]$/.test(plain)) return soft(plain.slice(0, -1)) + ito;
  return plain + ito; // papel: papelito
}

/** The absolute superlative in -ísimo (Nueva gramática § 7.4): the last vowel drops, the spelling keeps the sound. */
export function isimo(adj: string): string {
  let s = strip(adj);
  if (!/[aeolz]$/.test(s)) throw new Error(`isimo: the reference does not know the -ísimo of ${adj}`); // joven: jovencísimo
  if (/ble$/.test(s)) return s.slice(0, -3) + 'bilísimo'; // amable: amabilísimo (the Latin -bilis)
  if (/[^í]o$/.test(adj) && /io$/.test(s)) s = s.slice(0, -2); // limpio: limpísimo (frío keeps its í: friísimo)
  if (/[aeo]$/.test(s)) s = s.slice(0, -1);
  s = s.replace(/c$/, 'qu').replace(/g$/, 'gu').replace(/z$/, 'c');
  return s + 'ísimo';
}

export const IRREGULAR_COMPARATIVE: Record<string, string> = { bueno: 'mejor', malo: 'peor', grande: 'mayor', pequeño: 'menor' };

export const ORDINALS = ['primero', 'segundo', 'tercero', 'cuarto', 'quinto', 'sexto', 'séptimo', 'octavo', 'noveno', 'décimo'];
/** The ordinal right before a masculine singular noun: primero and tercero drop their -o. */
export const ordinalBeforeMasculine = (n: number): string => (n === 1 ? 'primer' : n === 3 ? 'tercer' : ORDINALS[n - 1]);

/** The pronoun after a preposition. entre, según, excepto, salvo, incluso, menos (= except) take yo and tú. */
export const YO_TU_PREPOSITIONS = new Set(['entre', 'según', 'excepto', 'salvo', 'incluso', 'menos']);
export function afterPreposition(prep: string, person: 'yo' | 'tú' | 'él' | 'ella' | 'usted' | 'nosotros' | 'ellos' | 'ustedes'): string {
  if (YO_TU_PREPOSITIONS.has(prep)) return person;
  const p = person === 'yo' ? 'mí' : person === 'tú' ? 'ti' : person;
  if (prep === 'con') return p === 'mí' ? 'conmigo' : p === 'ti' ? 'contigo' : `con ${p}`;
  return p;
}

/** Adjective-like words: -o, -a, -os, -as; bastante: -e, -e, -es, -es; cada never changes. */
export function agree(word: string, gender: 'm' | 'f', plural: boolean): string {
  if (word === 'cada') return 'cada';
  if (word.endsWith('e')) return plural ? word + 's' : word;
  const stem = word.replace(/o$/, '');
  return stem + (gender === 'f' ? 'a' : 'o') + (plural ? 's' : '');
}

/** alguno, ninguno: the short form right before a masculine singular noun, the long one without a noun. */
export function indefinite(word: 'alguno' | 'ninguno', gender: 'm' | 'f', beforeNoun: boolean): string {
  if (gender === 'f') return word.replace(/o$/, 'a');
  return beforeNoun ? word.replace(/uno$/, 'ún') : word;
}
