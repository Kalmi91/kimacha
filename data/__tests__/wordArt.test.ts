// The gate of data/wordArt.ts (the Rooftop-night word pictures): every picture file exists, is a small webp and is used once,
// every card id exists in its A1 list and its English meaning fits the picture; no card id has two pictures.
import fs from 'node:fs';
import path from 'node:path';
import { DEFAULT_SCENE, WORD_ART, wordArtFor } from '../wordArt';
import { findPcicItem, levelOfItem, setPcicTarget, type PcicTarget } from '../pcic';

const DIR = path.resolve(__dirname, '..', '..', 'assets', 'word-art', 'rooftop');
const MAX_BYTES = 14 * 1024;
const TARGET: Record<string, PcicTarget> = { h: 'hu', o: 'es', e: 'en', d: 'de' };
// What the English meaning of a card may say for each picture (same meaning, not same spelling).
const MEANING: Record<string, RegExp> = {
  cat: /\bcat\b/, dog: /\bdog\b/, mug: /\bmug\b/, water: /\bwater\b/, coffee: /\bcoffee\b/, house: /\bhouse\b/,
  night: /\bnight\b/, mother: /\bmother\b/, father: /\bfather\b/, friend: /\bfriend\b/, family: /\bfamily\b/,
  child: /\bchild\b/, bread: /\bbread\b/, money: /\bmoney\b/, beer: /\bbeer\b/, ticket: /\bticket\b/,
  doctor: /\bdoctor\b/, street: /\bstreet\b/, bus: /\bbus\b/, train: /\btrain\b/, food: /\bfood\b/,
  day: /\bday\b/, evening: /\bevening\b/, shop: /\b(shop|store)\b/,
};
const keys = Object.keys(WORD_ART);

describe('data/wordArt.ts word pictures', () => {
  afterEach(() => setPcicTarget('es'));

  it('there are 24 pictures and each has a meaning rule', () => {
    expect(keys).toHaveLength(24);
    expect(keys.filter((k) => !MEANING[k])).toEqual([]);
  });

  it('every picture file exists, is a webp under 14 KB, and the folder holds exactly the mapped files plus the default scene', () => {
    const bad: string[] = [];
    for (const k of keys) {
      const file = path.join(DIR, `${k}.webp`);
      if (!fs.existsSync(file)) { bad.push(`${k}: no file`); continue; }
      const buf = fs.readFileSync(file);
      if (buf.length > MAX_BYTES) bad.push(`${k}: ${buf.length} bytes`);
      if (buf.subarray(0, 4).toString() !== 'RIFF' || buf.subarray(8, 12).toString() !== 'WEBP') bad.push(`${k}: not a webp`);
    }
    expect(bad).toEqual([]);
    expect(fs.statSync(path.join(DIR, 'default-scene.webp')).size).toBeLessThanOrEqual(MAX_BYTES);
    expect(fs.readdirSync(DIR).filter((f) => f !== 'default-scene.webp').sort()).toEqual(keys.map((k) => `${k}.webp`).sort());
  });

  it('every picture is a separate source, none is the default scene', () => {
    const sources = keys.map((k) => WORD_ART[k].source);
    expect(new Set(sources).size).toBe(keys.length);
    expect(sources).not.toContain(DEFAULT_SCENE);
  });

  it('no card id belongs to two pictures, and wordArtFor finds each', () => {
    const seen = new Map<string, string>();
    const bad: string[] = [];
    for (const k of keys) {
      for (const id of WORD_ART[k].ids) {
        if (seen.has(id)) bad.push(`${id}: ${seen.get(id)} and ${k}`);
        seen.set(id, k);
        if (wordArtFor(id) !== WORD_ART[k].source) bad.push(`${id}: wordArtFor`);
      }
    }
    expect(bad).toEqual([]);
    expect(wordArtFor('h1')).toBeUndefined();
  });

  it('every id is a card of its A1 list, and its English meaning fits the picture', () => {
    const bad: string[] = [];
    for (const k of keys) {
      for (const id of WORD_ART[k].ids) {
        const target = TARGET[id[0]];
        if (!target) { bad.push(`${id}: unknown id space`); continue; }
        setPcicTarget(target);
        const item = findPcicItem(id);
        if (!item) bad.push(`${id}: no such card`);
        else if (levelOfItem(id) !== 'A1') bad.push(`${id}: not A1`);
        else if (!MEANING[k].test(item.en.toLowerCase())) bad.push(`${id}: "${item.en}" does not fit ${k}`);
      }
    }
    expect(bad).toEqual([]);
  });

  it('every picture has a Hungarian A1 card (the first slice is for the Hungarian beginner)', () => {
    expect(keys.filter((k) => !WORD_ART[k].ids.some((id) => id.startsWith('h')))).toEqual([]);
  });
});
