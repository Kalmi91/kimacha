// Row 830 (v4.2.26, B1 en→es, o891): the card word was "who" and the sentence under it said "Whoever".
// A card's word must stand in each of its example sentences as a word of its own, not only inside a longer
// word (who → whoever, ki → bárki, Haus → Krankenhaus). Checked on every deck the PCIC tab builds
// (data/words-open, data/words/en, data/words/hu, data/words/de and the hu/de gloss overlays), on every
// language side a card carries, the hint line included. A word that is simply absent from its sentence is
// the business of exampleSentenceCardWord.test.ts; this test only catches the word that is there as part of
// another word.
import fs from 'fs';
import path from 'path';
import { spawnSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';
import { conjugate, TENSES } from '@/lib/games/conjugate';

type Lang = 'en' | 'es' | 'hu' | 'de';
type Hit = { deck: string; key: string; lang: Lang; field: string; word: string; sentence: string; inside: string[] };

const OUT = process.env.SCAN_OUT;
const ROOT = path.join(__dirname, '..', '..');
const read = (rel: string) => JSON.parse(fs.readFileSync(path.join(ROOT, rel), 'utf8'));

// Pending Kálmán decision K7 (compounds): whether a German or Hungarian compound or prefixed verb that holds the
// card word (Stadtzentrum for Zentrum, tömegközlekedés for közlekedés, kinyomtatom for nyomtat) is this error.
// Until he decides, only the English and Spanish text of the cards is held to the rule; the German and Hungarian
// scan below is kept, switched off by this flag (on 2026-12-09 it found 563 German and 277 Hungarian sentences).
const CHECK_DE_HU_PENDING_K7_COMPOUNDS = false;
const CHECKED_LANGS = new Set<Lang>(CHECK_DE_HU_PENDING_K7_COMPOUNDS ? ['en', 'es', 'hu', 'de'] : ['en', 'es']);

// Sentences excused from the rule, one by one, each with its reason (deck key + field, e.g. d101528 sentence_en).
const EXCUSED: { key: string; field: string; reason: string }[] = read('data/__tests__/cardWordWholeWord.exceptions.json');
const excused = (key: string, field: string) => EXCUSED.some((e) => e.key === key && e.field === field);

// English expands its contractions first, so "don't" is not a "don" that holds "do".
const enTokens = (s: string) => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/’/g, "'")
  .replace(/\bcan't\b/g, 'can not').replace(/\bwon't\b/g, 'will not').replace(/n't\b/g, ' not').replace(/'(m|re|ve|ll|d)\b/g, ' $1')
  .replace(/\b(it|he|she|that|there|what|who|here|where|let)'s\b/g, '$1 s').replace(/[^a-z'\s-]/g, ' ').split(/[\s-]+/)
  .map((t) => t.replace(/^'+|'+$/g, '')).filter(Boolean);
const tokens = (lang: Lang, s: string) => lang === 'en' ? enTokens(s) : s.toLowerCase().split(/[^\p{L}]+/u).filter(Boolean);

// Words dropped from a several-word card word before its words are looked up (articles, "to", placeholders).
// A one-word card word is always looked up.
const DROP: Record<Lang, Set<string>> = {
  en: new Set(['to', 'the', 'a', 'an', 'be', 'something', 'someone', 'somebody', 'sth', 'sb', 'one', "one's", 'oneself', 'of', 'it']),
  es: new Set(['el', 'la', 'los', 'las', 'un', 'una', 'unos', 'unas', 'lo', 'se', 'de', 'del', 'a', 'al', 'en', 'con', 'por', 'para', 'que', 'y', 'o', 'algo', 'alguien']),
  hu: new Set(['a', 'az', 'egy', 'valami', 'valamit', 'valaki', 'valakit']),
  de: new Set(['der', 'die', 'das', 'den', 'dem', 'des', 'ein', 'eine', 'einen', 'einem', 'einer', 'sich', 'zu', 'etwas', 'jemand', 'jemanden', 'jemandem']),
};

const ES_CLITICS = /^(?:me|te|se|nos|os|lo|la|los|las|le|les){1,2}$/;
const ES_FUTURE = /^(?:é|ás|á|emos|éis|án|ía|ías|íamos|íais|ían)(?:me|te|se|nos|os|lo|la|los|las|le|les)?$/;
const esForms = new Map<string, Set<string>>();
function esConjugated(infinitive: string): Set<string> {
  let forms = esForms.get(infinitive);
  if (!forms) {
    forms = new Set(/(?:ar|er|ir|ír)$/.test(infinitive) ? TENSES.flatMap((t) => (conjugate(infinitive, t) ?? []).map((f) => f.form.toLowerCase())) : []);
    esForms.set(infinitive, forms);
  }
  return forms;
}

// Is `rest` an inflectional ending of the word w (a plural, a verb, adjective or case ending)? An ending that makes
// another word (who + ever, cual + quier, Haus + aufgabe) is not one. Hungarian stacks its case and person endings
// on the word, so any ending counts there.
function ending(lang: Lang, w: string, rest: string): boolean {
  if (rest === '') return true;
  switch (lang) {
    case 'en':
      return /^(?:s|es|ed|d|ing|er|ers|est|ly|n|en|'s|s')$/.test(rest) || (rest[0] === w[w.length - 1] && /^.(?:ed|ing|er|est|en)$/.test(rest)) ||
        (w.endsWith('e') && /^(?:r|rs|st)$/.test(rest)) || (w === 'blond' && rest === 'e');
    case 'es':
      // gender and number, and the full form of a shortened one (un → una, buen → bueno, gran → grande)
      if (/^(?:s|es)$/.test(rest) || (/[^aeiouáéíóú]$/.test(w) && /^(?:a|as|o|os|de|des)$/.test(rest))) return true;
      return /(?:ar|er|ir)$/.test(w) && (ES_CLITICS.test(rest) || ES_FUTURE.test(rest));
    case 'hu':
      return true;
    case 'de':
      return /^(?:e|n|s|en|er|es|em|ern|nen|st|t|et|te|ten|tet|test|ste|sten|ster|stes|stem|d|de|den|der|des|dem)$/.test(rest);
  }
}
const inflected = (lang: Lang, w: string, t: string) => t !== w && t.startsWith(w) && ending(lang, w, t.slice(w.length));

// Does the longer word t hold the word w as a word of its own making: w with an ending that makes another word
// (who + ever), or w at the end of a compound, inflected or not (bár + ki, week + end, Kranken + haus,
// olvasó + klub + ba)? Letters that merely occur in the middle of another word (us in house) are not the word.
// A Hungarian word shorter than four letters counts inside a compound only at its very end (ki in bárki).
// English compounds rarely take an ending in these sentences, while chance endings are common (mis-take-s,
// b-locked), so an English word counts only at the very end of a longer word with at least three letters before it.
function holds(lang: Lang, w: string, t: string): boolean {
  if (t === w || !t.includes(w)) return false;
  if (t.startsWith(w) && !ending(lang, w, t.slice(w.length))) return true;
  for (let i = t.indexOf(w, 1); i > 0; i = t.indexOf(w, i + 1)) {
    const rest = t.slice(i + w.length);
    if (lang === 'en') {
      if (rest === '' && i >= 3) return true;
    } else if (lang === 'de' && /^(?:ge|zu)$/.test(t.slice(0, i))) {
      continue; // gefahren, zu fahren written as one: a form of the verb itself
    } else if (rest === '' || (ending(lang, w, rest) && (lang !== 'hu' || w.length >= 4))) return true;
  }
  return false;
}

function whole(lang: Lang, w: string, toks: string[]): boolean {
  if (toks.some((t) => t === w || inflected(lang, w, t))) return true;
  if (lang === 'es') {
    const forms = esConjugated(w.replace(/se$/, ''));
    return toks.some((t) => forms.has(t));
  }
  return false;
}

// The words of a card word to look up, one list per alternative ("to try, to taste", "el carro / el coche").
// A one-word alternative is looked up whatever its length (who, ki); in a several-word one the short words are
// mostly grammar (in, or, is), so only its words of four letters or more are.
function alternatives(lang: Lang, word: string): string[][] {
  // an ending card (-nak/-nek) has no word of its own to look for
  return word.replace(/\([^)]*\)/g, ' ').split(/[;,/]/).filter((alt) => !/^\s*-/.test(alt)).map((alt) => {
    const all = tokens(lang, alt);
    const content = all.length === 1 ? all : all.filter((t) => !DROP[lang].has(t));
    const ws = content.length === 1 ? content : content.filter((t) => t.length >= 4);
    return lang === 'es' && ws.length === 1 ? [ws[0].replace(/(?<=(?:ar|er|ir))se$/, '')] : ws;
  }).filter((ws) => ws.length > 0 && ws.every((w) => w.length >= 2));
}

// The longer words of the sentence that hold the card word, when the card word itself is not in it; [] = fine.
function insideOnly(lang: Lang, word: string, sentence: string): string[] {
  const toks = tokens(lang, sentence.replace(/\*/g, ''));
  const alts = alternatives(lang, word);
  // pocket knife → pocketknife is the same word written together
  if (!alts.length || alts.some((ws) => ws.every((w) => whole(lang, w, toks)) || (ws.length > 1 && whole(lang, ws.join(''), toks)))) return [];
  const inside = new Set<string>();
  for (const ws of alts) {
    for (const w of ws) {
      if (whole(lang, w, toks)) continue;
      for (const t of toks) if (holds(lang, w, t)) inside.add(t);
    }
  }
  return [...inside];
}

// The cards whose English sentence is excused from carrying the card word, with the reason, are listed once, for
// exampleSentenceCardWord.test.ts (tener sed is "be thirsty", el fin de semana is "the weekend"); they are excused
// here too, on the words-open card and on the de card made from it (src o<order>).
const EXCUSED_EN = new Set((read('data/__tests__/exampleSentenceCardWord.exceptions.json') as { order: number }[]).map((e) => `o${e.order}`));

type Side = { lang: Lang; field: string; word?: string; sentence?: string };
// The excused sentences that still break the rule (an excuse whose sentence was fixed must go from the list).
const stillExcused = new Set<string>();
function scan(deck: string, key: string, sides: Side[], hits: Hit[]): number {
  let checked = 0;
  for (const s of sides) {
    if (!s.word || !s.sentence || !CHECKED_LANGS.has(s.lang)) continue;
    checked++;
    const inside = insideOnly(s.lang, s.word, s.sentence);
    if (!inside.length) continue;
    if (excused(key, s.field)) stillExcused.add(`${key} ${s.field}`);
    else hits.push({ deck, key, lang: s.lang, field: s.field, word: s.word, sentence: s.sentence, inside });
  }
  return checked;
}

type Gloss = { k: number; hu?: string; de?: string; sentence_hu?: string; sentence_de?: string };
function glossOf(dir: string, levels: string[]): Map<number, { hu?: Gloss; de?: Gloss }> {
  const map = new Map<number, { hu?: Gloss; de?: Gloss }>();
  for (const lang of ['hu', 'de'] as const) {
    if (!fs.existsSync(path.join(ROOT, dir, `gloss-${lang}`))) continue;
    for (const lv of levels) {
      for (const g of read(`${dir}/gloss-${lang}/${lv}.json`) as Gloss[]) map.set(g.k, { ...map.get(g.k), [lang]: g });
    }
  }
  return map;
}
const glossSides = (g?: { hu?: Gloss; de?: Gloss }): Side[] => [
  { lang: 'hu', field: 'gloss-hu sentence_hu', word: g?.hu?.hu, sentence: g?.hu?.sentence_hu },
  { lang: 'de', field: 'gloss-de sentence_de', word: g?.de?.de, sentence: g?.de?.sentence_de },
];

describe('the card word stands in its example sentence as a word of its own (row 830)', () => {
  it('tells the card word apart from a longer word that holds it', () => {
    expect(insideOnly('en', 'who', '*Whoever* is hungry, eats.')).toEqual(['whoever']);
    expect(insideOnly('en', 'who', 'The person who arrives first picks the table.')).toEqual([]);
    expect(insideOnly('en', 'what', 'Whatever you say.')).toEqual(['whatever']);
    expect(insideOnly('en', 'to play', 'She played and is still playing.')).toEqual([]);
    expect(insideOnly('en', 'to do', "I don't know.")).toEqual([]);
    expect(insideOnly('es', 'cual', 'Cualquier día.')).toEqual(['cualquier']);
    expect(insideOnly('en', 'us, to us', 'We will see each other at my house.')).toEqual([]);
    expect(insideOnly('en', 'the end', 'What do you do on the weekend?')).toEqual(['weekend']);
    expect(insideOnly('es', 'la casa', 'Las casas son grandes.')).toEqual([]);
    expect(insideOnly('es', 'un', 'Tiene una casa.')).toEqual([]);
    expect(insideOnly('es', 'hablar', 'Quiero hablarle y le hablaré mañana.')).toEqual([]);
    expect(insideOnly('es', 'ir', 'Voy a escribir.')).toEqual([]);
    expect(insideOnly('es', 'ir', 'Quiero salir.')).toEqual(['salir']);
    expect(insideOnly('hu', 'ki', 'Bárki jöhet.')).toEqual(['bárki']);
    expect(insideOnly('hu', 'ház', 'A házban vagyok.')).toEqual([]);
    expect(insideOnly('de', 'das Haus', 'Ich gehe ins Krankenhaus.')).toEqual(['krankenhaus']);
    expect(insideOnly('de', 'das Haus', 'Die Häuser und das Hauses Dach.')).toEqual([]);
    expect(insideOnly('de', 'fahren', 'Ich bin gefahren.')).toEqual([]);
    expect(insideOnly('en', 'to get close', 'Get a little closer.')).toEqual([]);
  });

  it('the hint gate (R12, scripts/multi-meaning-rules.mjs) turns down a marked word built on the card word', () => {
    const rules = pathToFileURL(path.join(ROOT, 'scripts', 'multi-meaning-rules.mjs')).href;
    const code = `
      import { checkMultiMeaning } from ${JSON.stringify(rules)};
      const out = [];
      checkMultiMeaning({
        cards: JSON.parse(process.argv[1]), qKey: 'en', aKey: 'es', hintKey: 'hint_en', articles: ['a', 'an', 'the'], ignore: ['to'],
        tag: (c) => '#' + c.order, fail: (rule, msg) => out.push(rule + ' ' + msg), splitAlternatives: true, stripQualifiers: true,
      });
      console.log(JSON.stringify(out));
    `;
    const cards = [
      { order: 1, en: 'who', es: 'quien', hint_en: '*Whoever* is hungry, eats.' },
      { order: 2, en: 'who', es: 'quién', hint_en: '*Who* is that man?' },
      { order: 3, en: 'sign, signal', es: 'la señal', hint_en: 'There is no *signal* here.' },
      { order: 4, en: 'sign', es: 'el letrero', hint_en: 'The *sign* says stop.' },
      { order: 5, en: 'to play', es: 'jugar', hint_en: 'They *played* all day.' },
      { order: 6, en: 'to play', es: 'tocar', hint_en: 'She *plays* the piano.' },
    ];
    const r = spawnSync(process.execPath, ['--input-type=module', '-e', code, JSON.stringify(cards)], { encoding: 'utf8' });
    expect(r.status).toBe(0);
    const out: string[] = JSON.parse(r.stdout.trim().split(/\r?\n/).pop() ?? '[]');
    expect(out.filter((m) => m.startsWith('R12'))).toEqual([expect.stringMatching(/^R12 #1: .*Whoever/)]);
  });

  it('keeps the excused sentences few, unique and explained', () => {
    expect(EXCUSED.length).toBeLessThanOrEqual(10);
    expect(new Set(EXCUSED.map((e) => `${e.key} ${e.field}`)).size).toBe(EXCUSED.length);
    for (const e of EXCUSED) expect(e.reason.trim().length).toBeGreaterThan(40);
  });

  it('holds on every deck and every checked language side of a card', () => {
    const hits: Hit[] = [];
    let checked = 0;
    const OPEN = ['a1', 'a2', 'b1', 'b2', 'c1'];
    const openGloss = glossOf('data/words-open', OPEN);
    for (const lv of OPEN) {
      for (const c of read(`data/words-open/${lv}.json`)) {
        checked += scan('words-open', `o${c.order}`, [
          { lang: 'en', field: 'sentence_en', word: c.en, sentence: EXCUSED_EN.has(`o${c.order}`) ? undefined : c.sentence_en },
          { lang: 'en', field: 'hint_en', word: c.en, sentence: c.hint_en },
          { lang: 'es', field: 'sentence_es', word: c.es, sentence: c.sentence_es },
          ...glossSides(openGloss.get(c.order)),
        ], hits);
      }
    }
    const EN = ['a0', 'a1', 'a2', 'b1', 'b2', 'c1'];
    const enGloss = glossOf('data/words/en', EN);
    for (const lv of EN) {
      for (const c of read(`data/words/en/${lv}.json`)) {
        checked += scan('words/en', `e${c.id}`, [
          { lang: 'en', field: 'sentence_en', word: c.en, sentence: c.sentence_en },
          { lang: 'es', field: 'sentence_es', word: c.es, sentence: c.sentence_es },
          { lang: 'es', field: 'hint_es', word: c.es, sentence: c.hint_es },
          ...glossSides(enGloss.get(c.id)),
        ], hits);
      }
    }
    const HU = ['a0', 'a1', 'a2', 'b1', 'b2', 'c1'];
    const huGloss = glossOf('data/words/hu', HU);
    for (const lv of HU) {
      for (const c of read(`data/words/hu/${lv}.json`)) {
        checked += scan('words/hu', `h${c.id}`, [
          { lang: 'hu', field: 'sentence_hu', word: c.hu, sentence: c.sentence_hu },
          { lang: 'es', field: 'sentence_es', word: c.es, sentence: c.sentence_es },
          { lang: 'en', field: 'sentence_en', word: c.en, sentence: c.sentence_en },
          ...glossSides(huGloss.get(c.id)).filter((s) => s.lang === 'de'),
        ], hits);
      }
    }
    for (const lv of ['a1', 'a2', 'b1', 'b2', 'c1']) {
      for (const c of read(`data/words/de/${lv}.json`)) {
        checked += scan('words/de', `d${c.id}`, [
          { lang: 'de', field: 'sentence_de', word: c.de, sentence: c.sentence_de },
          { lang: 'es', field: 'sentence_es', word: c.es, sentence: c.sentence_es },
          { lang: 'en', field: 'sentence_en', word: c.en, sentence: EXCUSED_EN.has(c.src) ? undefined : c.sentence_en },
          { lang: 'hu', field: 'sentence_hu', word: c.hu, sentence: c.sentence_hu },
        ], hits);
      }
    }
    if (OUT) fs.writeFileSync(OUT, JSON.stringify({ checked, hits }, null, 1));
    expect(checked).toBeGreaterThan(CHECK_DE_HU_PENDING_K7_COMPOUNDS ? 75000 : 35000);
    expect(hits).toEqual([]);
    expect(EXCUSED.map((e) => `${e.key} ${e.field}`).filter((k) => !stillExcused.has(k))).toEqual([]);
  });
});
