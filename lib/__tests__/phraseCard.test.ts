// A set phrase of a few words as one card (pos "phrase", "al rato"): the rules of scripts/words-open-check.mjs, the typed
// answer, the gap of the sentence, the distractors of the choice tasks and the tap on a word of the phrase.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { findPcicItem, levelOfItem, setPcicTarget, type PcicItem } from '@/data/pcic';
import type { WordEntry } from '@/data/words';
import { glossPhrases, type GlossInfo } from '@/lib/games/gloss';
import { gradePcicAnswer } from '@/lib/pcicMatch';
import { buildGlossMap } from '@/lib/games/gloss';
import { phraseDistractorPool, phraseDistractorsOf } from '@/lib/phraseDistractors';
import { posOf } from '@/lib/pcicPos';
import { gapByLemma, gapTaskFor } from '@/lib/practice/gapFill';

const ROOT = path.join(__dirname, '..', '..');
const LEVELS = ['a1', 'a2', 'b1', 'b2', 'c1'];

/** The real words-open data plus one card at the end of B1, through the real check script. */
function check(card: Record<string, unknown>): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'words-open-'));
  try {
    let max = 0;
    for (const lv of LEVELS) {
      const cards = JSON.parse(fs.readFileSync(path.join(ROOT, 'data', 'words-open', `${lv}.json`), 'utf8'));
      for (const c of cards) max = Math.max(max, c.order);
      fs.writeFileSync(path.join(dir, `${lv}.json`), JSON.stringify(cards));
    }
    const file = path.join(dir, 'b1.json');
    const b1 = JSON.parse(fs.readFileSync(file, 'utf8'));
    b1.push({ order: max + 1, level: 'B1', pos: 'phrase', lemma: 'sin demora', es: 'sin demora', en: 'without delay', sentence_es: 'Te llamo hoy sin demora.', sentence_en: "I'll call you today without delay.", sentence_lemmas: ['te', 'llamar', 'hoy', 'sin demora', 'sin demora'], ...card });
    fs.writeFileSync(file, JSON.stringify(b1));
    const r = spawnSync(process.execPath, [path.join(ROOT, 'scripts', 'words-open-check.mjs'), '--dir', dir, '--level', 'b1'], { encoding: 'utf8' });
    return r.stdout;
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
}

describe('words-open-check: a phrase card', () => {
  jest.setTimeout(60_000);

  it('accepts a good phrase card', () => {
    expect(check({})).toContain('ZÖLD');
  });

  it('rejects a phrase of one word', () => {
    expect(check({ lemma: 'demora', es: 'demora', sentence_lemmas: ['te', 'llamar', 'hoy', 'sin', 'demora'] })).toMatch(/R2: 1 hiba/);
  });

  it('rejects a word card with a space', () => {
    expect(check({ pos: 'adv' })).toMatch(/R2: 1 hiba/);
  });

  it('rejects a phrase that is broken up in its sentence', () => {
    const out = check({ sentence_es: 'Te llamo sin hoy demora.', sentence_lemmas: ['te', 'llamar', 'sin demora', 'hoy', 'sin demora'] });
    expect(out).toMatch(/R4: \d+ hiba/);
  });
});

describe('a phrase card in the app', () => {
  it('the typed answer is the whole phrase', () => {
    expect(gradePcicAnswer('al rato', 'al rato', false, 'es').match).toBe('exact');
    expect(gradePcicAnswer('rato', 'al rato', false, 'es').match).toBe('wrong');
  });

  it('the gap of the sentence is the whole phrase', () => {
    expect(gapByLemma('Te llamo al rato.', { lemma: 'al rato', sentenceLemmas: ['te', 'llamar', 'al rato', 'al rato'] }))
      .toEqual({ before: 'Te llamo ', answer: 'al rato', after: '.' });
  });

  const card = (id: string, es: string, pos: PcicItem['pos'], kind: PcicItem['kind'] = 'phrase'): PcicItem => ({ id, es, en: es, kind, section: '', order: 0, pos });
  const phrases = [card('o1', 'al rato', 'phrase'), card('o2', 'sin falta', 'phrase'), card('o3', 'de repente', 'phrase'), card('o4', 'por fin', 'phrase')];
  const adverbs = [card('o5', 'ahora', 'adv', 'word'), card('o6', 'luego', 'adv', 'word')];
  const sentences = [card('o7', 'Te llamo al rato.', 'phrase', 'sentence')];

  it('the distractors are other phrases when there are three, never a sentence', () => {
    const pool = phraseDistractorPool(phrases[0], [...phrases, ...adverbs, ...sentences], adverbs);
    expect(pool.map((i) => i.id)).toEqual(['o2', 'o3', 'o4']);
  });

  it('with fewer than three other phrases they are short adverbs of the level', () => {
    const pool = phraseDistractorPool(phrases[0], [...phrases.slice(0, 3), ...sentences], [...adverbs, ...sentences, card('o8', 'a lo mejor', 'adv')]);
    expect(pool.map((i) => i.id)).toEqual(['o5', 'o6']);
  });
});

describe('a tap on a word of the phrase', () => {
  const phrase: WordEntry = { id: 999999, level: 'B1', es: 'al rato', en: 'later', sentence_es: '', sentence_en: '', pos: 'phrase' };

  it('shows the phrase on a word without a card of its own; a word with its own card keeps it', () => {
    const map = new Map<string, GlossInfo>();
    glossPhrases('Te llamo al rato.', map, { learnedLang: 'es', nativeLang: 'en' }, [phrase]);
    expect([...map.keys()]).toEqual(['al']);
    expect(map.get('al')).toMatchObject({ learned: 'al rato', native: 'later' });
  });

  const tap = (text: string, cards: WordEntry[]) => {
    const map = new Map<string, GlossInfo>();
    glossPhrases(text, map, { learnedLang: 'es', nativeLang: 'en' }, cards);
    return map;
  };

  it('shows nothing on a word that also stands outside the phrase', () => {
    expect([...tap('Te llamo al rato, voy al cine.', [phrase]).keys()]).toEqual([]);
  });

  it('shows the phrase when every occurrence of the word stands in it', () => {
    expect(tap('Al rato te llamo, o al rato paso.', [phrase]).get('al')?.learned).toBe('al rato');
  });

  it('shows nothing on a word that two different phrases want', () => {
    const other: WordEntry = { ...phrase, id: 999998, es: 'al fin', en: 'at last' };
    expect([...tap('Al fin llegó, al rato se fue.', [phrase, other]).keys()]).toEqual([]);
  });
});

describe('the card "al rato"', () => {
  beforeAll(() => setPcicTarget('es'));
  const card = () => findPcicItem('o5383')!;

  it('has the phrase chip, the whole phrase as its gap and other phrases as its distractors', () => {
    expect(card()).toMatchObject({ es: 'al rato', kind: 'phrase', pos: 'phrase' });
    expect(posOf(card())).toEqual({ pos: 'phrase' });
    expect(gapTaskFor(card(), 'es')).toMatchObject({ before: 'Ahora estoy comiendo, te llamo ', answer: 'al rato', after: '.' });
    const pool = phraseDistractorsOf(card())!;
    expect(pool.length).toBeGreaterThanOrEqual(3);
    expect(pool.filter((i) => i.kind === 'sentence' || i.pos !== 'phrase' || !['A1', 'A2', 'B1'].includes(levelOfItem(i.id)!))).toEqual([]);
  });

  it('a tap on "al" shows the phrase, a tap on "rato" the card of rato', () => {
    const map = buildGlossMap('Te llamo al rato.', { learnedLang: 'es', nativeLang: 'en' });
    expect(map.get('al')?.learned).toBe('al rato');
    expect(map.get('rato')?.learned).toBe('el rato');
  });

  it('a word that only ends a phrase does not show it outside the phrase', () => {
    const map = buildGlossMap('La torre es alta y quiero ver las cuentas.', { learnedLang: 'es', nativeLang: 'en' });
    expect(map.get('alta')?.learned).not.toBe('en voz alta');
    expect(map.get('cuentas')?.learned).not.toBe('a fin de cuentas');
  });

  it('a word without a card of its own shows the phrase inside it', () => {
    const map = buildGlossMap('Lo hice de volada.', { learnedLang: 'es', nativeLang: 'en' });
    expect(map.get('volada')?.learned).toBe('de volada');
  });
});
