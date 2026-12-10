// A Spanish verb card (data/words-open, and the es side of data/words/en) shows its infinitive in the example
// sentence as a whole word: "ir", not "voy" (row 398). For a -se verb the form without -se also counts
// ("levantar" for "levantarse"), and so does the infinitive with 1-2 attached pronouns, which is still unconjugated
// ("levantarme", "dármelo"; compared without accents). Ratchet: today's deviations are in verbCardInfinitive.baseline.json, each with a
// reason and bound to the exact card word and sentence. A new card or a changed sentence must pass; a fixed card
// must leave the list, and the list never grows.
import fs from 'fs';
import path from 'path';

const ROOT = path.join(__dirname, '..', '..');
const DECKS: { deck: string; key: 'order' | 'id' }[] = [{ deck: 'words-open', key: 'order' }, { deck: 'words/en', key: 'id' }];
const LEVEL_FILE = /^(a0|a1|a2|b1|b2|c1|c2)\.json$/;
const LOW = new Set(['a0', 'a1', 'a2']);
// The list only shrinks: this is the size on 2026-12-09. Never raise it.
const BASELINE_MAX = 1228;

const INFINITIVE = /^\p{L}*(?:ar|er|ir|ír)(?:se)?$/u;
const NOT_LETTER_BEFORE = '(?<![\\p{L}\\p{N}_])';
const NOT_LETTER_AFTER = '(?![\\p{L}\\p{N}_])';
const CLITICS = '(?:me|te|se|nos|os|lo|la|los|las|le|les){1,2}';

/** The infinitive head of each alternative of the card word ("volver / regresar", "solicitar (un empleo)"). */
function infinitiveHeads(es: string): string[] {
  return es.normalize('NFC').toLowerCase().replace(/\([^)]*\)/g, ' ').split(/[/;,]/)
    .map((alt) => alt.trim().split(/\s+/)[0] ?? '')
    .filter((h) => INFINITIVE.test(h));
}

const escape = (w: string) => w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const fold = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').normalize('NFC');

function hasWholeWord(sentence: string, word: string): boolean {
  return new RegExp(`${NOT_LETTER_BEFORE}${escape(word)}${NOT_LETTER_AFTER}`, 'iu').test(sentence);
}

/** The infinitive with 1-2 attached pronouns as one word ("levantarme", "dármelo"), accents ignored. */
function hasInfinitiveWithPronouns(sentence: string, base: string): boolean {
  return new RegExp(`${NOT_LETTER_BEFORE}${escape(fold(base))}${CLITICS}${NOT_LETTER_AFTER}`, 'iu').test(fold(sentence));
}

function showsInfinitive(heads: string[], sentence: string): boolean {
  const s = sentence.normalize('NFC');
  return heads.some((h) => {
    const base = h.endsWith('se') ? h.slice(0, -2) : h;
    return hasWholeWord(s, h) || (h.endsWith('se') && hasWholeWord(s, base)) || hasInfinitiveWithPronouns(s, base);
  });
}

type Card = { id: string; level: string; es: string; sentence: string; heads: string[]; ok: boolean };

function verbCards(): Card[] {
  const out: Card[] = [];
  for (const { deck, key } of DECKS) {
    const dir = path.join(ROOT, 'data', deck);
    for (const file of fs.readdirSync(dir).filter((f) => LEVEL_FILE.test(f)).sort()) {
      const level = file.slice(0, 2);
      const raw: Record<string, unknown>[] = JSON.parse(fs.readFileSync(path.join(dir, file), 'utf8'));
      for (const c of raw) {
        const es = typeof c.es === 'string' ? c.es : '';
        const sentence = typeof c.sentence_es === 'string' ? c.sentence_es : '';
        if (c.pos !== 'verb' || !sentence.trim()) continue;
        const heads = infinitiveHeads(es);
        if (!heads.length) continue; // a form card ("yo soy", "trabajó") teaches the form itself
        out.push({ id: `${deck}/${level}/${String(c[key])}`, level, es, sentence, heads, ok: showsInfinitive(heads, sentence) });
      }
    }
  }
  return out;
}

const cards = verbCards();
const byId = new Map(cards.map((c) => [c.id, c]));
const baseline: { reasons: Record<string, string>; cards: Record<string, [string, string, string]> } = JSON.parse(
  fs.readFileSync(path.join(__dirname, 'verbCardInfinitive.baseline.json'), 'utf8'),
);

function idOrder(a: string, b: string): number {
  const [x, y] = [a.split('/'), b.split('/')];
  const [dx, dy] = [x.slice(0, -2).join('/'), y.slice(0, -2).join('/')];
  if (dx !== dy) return dx < dy ? -1 : 1;
  if (x[x.length - 2] !== y[y.length - 2]) return x[x.length - 2] < y[y.length - 2] ? -1 : 1;
  return Number(x[x.length - 1]) - Number(y[y.length - 1]);
}

describe('Spanish verb cards show the infinitive in the example sentence', () => {
  it('the scan is not silently empty', () => {
    expect(cards.length).toBeGreaterThanOrEqual(1500);
    expect(new Set(cards.map((c) => c.id)).size).toBe(cards.length);
  });

  it('the rule: the infinitive as a whole word, -se optional, form cards out of scope', () => {
    expect(infinitiveHeads('ir')).toEqual(['ir']);
    expect(infinitiveHeads('volver / regresar')).toEqual(['volver', 'regresar']);
    expect(infinitiveHeads('solicitar (un empleo)')).toEqual(['solicitar']);
    expect(infinitiveHeads('carecer de')).toEqual(['carecer']);
    expect(infinitiveHeads('oír')).toEqual(['oír']);
    expect(infinitiveHeads('yo soy')).toEqual([]);
    expect(infinitiveHeads('trabajó')).toEqual([]);
    expect(showsInfinitive(['ir'], 'Ella va con él.')).toBe(false);
    expect(showsInfinitive(['ir'], 'Ella quiere ir con él.')).toBe(true);
    expect(showsInfinitive(['ir'], 'Ir al cine es caro.')).toBe(true);
    expect(showsInfinitive(['ir'], 'Irene viene.')).toBe(false);
    expect(showsInfinitive(['levantarse'], 'Es bueno levantarse temprano.')).toBe(true);
    expect(showsInfinitive(['levantarse'], 'Hay que levantar la mano.')).toBe(true);
    expect(showsInfinitive(['levantarse'], 'Me levanto a las siete.')).toBe(false);
    expect(showsInfinitive(['levantarse'], 'Quiero levantarme temprano.')).toBe(true);
    expect(showsInfinitive(['dar'], '¿Puedes dármelo mañana?')).toBe(true);
    expect(showsInfinitive(['levantarse'], 'Nos levantamos a las siete.')).toBe(false);
    expect(showsInfinitive(['oír'], 'Me gusta oír música.')).toBe(true);
    expect(showsInfinitive(['volver', 'regresar'], 'Quiero regresar mañana.')).toBe(true);
  });

  it('no new deviation outside the baseline (a new or changed card must pass)', () => {
    const bad: string[] = [];
    for (const c of cards) {
      if (c.ok) continue;
      const known = baseline.cards[c.id];
      if (known && known[1] === c.es && known[2] === c.sentence) continue;
      const why = known ? 'changed since the baseline, so it must now pass' : 'new deviation';
      bad.push(`${c.id} "${c.es}": "${c.sentence}" has no "${c.heads[0]}" (${why}). Fix: use the infinitive as a whole word in sentence_es`);
    }
    expect(bad).toEqual([]);
  });

  it('no stale baseline entry (the list only shrinks)', () => {
    const stale: string[] = [];
    for (const [id, [, es, sentence]] of Object.entries(baseline.cards)) {
      const c = byId.get(id);
      if (!c) stale.push(`${id}: card is gone or no longer a verb card with a sentence, remove the entry`);
      else if (c.ok) stale.push(`${id}: the sentence now shows the infinitive, remove the entry`);
      else if (c.es !== es || c.sentence !== sentence) stale.push(`${id}: card changed, remove the entry and fix the sentence`);
    }
    expect(stale).toEqual([]);
  });

  it('baseline entries are reasoned, bounded and sorted', () => {
    const ids = Object.keys(baseline.cards);
    expect(ids.length).toBeLessThanOrEqual(BASELINE_MAX);
    expect(ids).toEqual([...ids].sort(idOrder));
    for (const text of Object.values(baseline.reasons)) {
      expect(text.trim().length).toBeGreaterThan(20);
      expect(/^(TODO|TBD)\b/i.test(text.trim())).toBe(false);
    }
    const wrong: string[] = [];
    for (const [id, [reason]] of Object.entries(baseline.cards)) {
      const level = id.split('/').slice(-2)[0];
      if (!baseline.reasons[reason]) wrong.push(`${id}: unknown reason "${reason}"`);
      if (LOW.has(level) !== reason.startsWith('a0-a2-')) wrong.push(`${id}: reason "${reason}" does not fit level ${level}`);
    }
    expect(wrong).toEqual([]);
  });
});
