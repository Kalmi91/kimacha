// The gate of data/wordArt.ts (the Rooftop-night word pictures): every picture file exists, is a small webp and is used once,
// every card id exists in its level list with an English meaning the generator saw for that picture; no card id has two pictures;
// and no card of the four languages is left without a picture (a card with a photo shows its drawing on the answer).
import fs from 'node:fs';
import path from 'node:path';
import { DEFAULT_SCENE, WORD_ART, wordArtFor } from '../wordArt';
import { findPcicItem, pcicItemsForLevel, PCIC_LEVELS, setPcicTarget, type PcicTarget } from '../pcic';
import meanings from './wordArtMeanings.json';
import huSounds from '../grammar/sounds-hu.json';
import esSounds from '../grammar/sounds-es.json';
import enSounds from '../grammar/sounds-en.json';
import deSounds from '../grammar/sounds-de.json';

const DIR = path.resolve(__dirname, '..', '..', 'assets', 'word-art', 'rooftop');
const MAX_BYTES = 14 * 1024;
const TARGET: Record<string, PcicTarget> = { h: 'hu', o: 'es', e: 'en', d: 'de' };
// An extra check for the first 24: what the English meaning of a card may say (same meaning, not same spelling).
// (the plural and the everyday synonym count: "the dogs", "mom", "cash", "cup").
const MEANING: Record<string, RegExp> = {
  cat: /\bcats?\b/, dog: /\bdogs?\b/, mug: /\b(mug|cup)\b/, water: /\bwater\b/, coffee: /\bcoffee\b/, house: /\bhouses?\b/,
  night: /\b(night|dark sky)\b/, mother: /\b(mother|mom|mama)\b/, father: /\b(father|dad)\b/, friend: /\bfriends?\b/, family: /\bfamily\b/,
  child: /\b(child|children)\b/, bread: /\bbread\b/, money: /\b(money|cash|banknote)\b/, beer: /\bbeer\b/, ticket: /\bticket\b/,
  doctor: /\bdoctors?\b/, street: /\bstreets?\b/, bus: /\b(bus|buses)\b/, train: /\btrain\b/, food: /\b(food|meal)\b/,
  day: /\bdays?\b/, evening: /\bevening\b/, shop: /\b(shops?|stores?)\b/,
};
const keys = Object.keys(WORD_ART);
const MEANINGS = meanings as Record<string, string[]>;
// What gen_map.py prints.
const PICTURES = 6852;
// A word of the letter-sound lessons that is no card has its own picture: its id is the picture's key, s-...
const SOUND_ART = new Set([huSounds, esSounds, enSounds, deSounds].flatMap((course) => Object.values(course.words as Record<string, { art?: string }>).map((w) => w.art)));

describe('data/wordArt.ts word pictures', () => {
  afterEach(() => setPcicTarget('es'));

  it('there are as many pictures as the generator made, each with its meanings', () => {
    expect(keys).toHaveLength(PICTURES);
    expect(Object.keys(MEANINGS).sort()).toEqual([...keys].sort());
    expect(Object.keys(MEANING).filter((k) => !WORD_ART[k])).toEqual([]);
  });

  it('every picture file exists, is a webp under 14 KB, and the folder holds exactly the mapped files plus the default scene', () => {
    const bad: string[] = [];
    // one numbered folder per map file (see data/wordArt.ts)
    const files = (fs.readdirSync(DIR, { recursive: true }) as string[]).filter((f) => f.endsWith('.webp') && f !== 'default-scene.webp');
    const fileOf = new Map(files.map((f) => [path.basename(f, '.webp'), path.join(DIR, f)]));
    for (const k of keys) {
      const file = fileOf.get(k);
      if (!file) { bad.push(`${k}: no file`); continue; }
      const buf = fs.readFileSync(file);
      if (buf.length > MAX_BYTES) bad.push(`${k}: ${buf.length} bytes`);
      if (buf.subarray(0, 4).toString() !== 'RIFF' || buf.subarray(8, 12).toString() !== 'WEBP') bad.push(`${k}: not a webp`);
    }
    expect(bad).toEqual([]);
    expect(fs.statSync(path.join(DIR, 'default-scene.webp')).size).toBeLessThanOrEqual(MAX_BYTES);
    expect(files.map((f) => path.basename(f, '.webp')).sort()).toEqual([...keys].sort());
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

  it('every id is a card of its language whose English meaning fits the picture, or a word of the sound lessons', () => {
    const bad: string[] = [];
    for (const k of keys) {
      for (const id of WORD_ART[k].ids) {
        if (id === k && k.startsWith('s-')) {
          if (!SOUND_ART.has(id)) bad.push(`${id}: no sound lesson shows it`);
          continue;
        }
        const target = TARGET[id[0]];
        if (!target) { bad.push(`${id}: unknown id space`); continue; }
        setPcicTarget(target);
        const item = findPcicItem(id);
        if (!item) bad.push(`${id}: no such card`);
        else if (!MEANINGS[k]?.includes(item.en)) bad.push(`${id}: "${item.en}" is not a meaning of ${k}`);
        else if (MEANING[k] && !MEANING[k].test(item.en.toLowerCase())) bad.push(`${id}: "${item.en}" does not fit ${k}`);
      }
    }
    expect(bad).toEqual([]);
  });

  it.each(Object.values(TARGET))('every %s card has a picture, a card with a photo too, on every level', (target) => {
    setPcicTarget(target);
    const missing = PCIC_LEVELS.flatMap((level) => pcicItemsForLevel(level).filter((item) => !wordArtFor(item.id)).map((item) => `${level} ${item.id}: ${item.en}`));
    expect(missing).toEqual([]);
  });

  it('every picture of the generated map is a getter, so none is required at startup', () => {
    expect(keys.filter((k) => !Object.getOwnPropertyDescriptor(WORD_ART[k], 'source')?.get)).toEqual([]);
  });

  it('building the id index loads no picture, asking for one card loads only its own', () => {
    jest.isolateModules(() => {
      const fresh = require('../wordArt') as typeof import('../wordArt');
      const loads = keys.map((k) => {
        const get = jest.fn(() => k as never);
        Object.defineProperty(fresh.WORD_ART[k], 'source', { get, configurable: true });
        return get;
      });
      expect(fresh.wordArtFor('h1')).toBeUndefined();
      expect(loads.filter((get) => get.mock.calls.length > 0)).toHaveLength(0);
      expect(fresh.wordArtFor(fresh.WORD_ART.cat.ids[0])).toBe('cat');
      expect(loads.filter((get) => get.mock.calls.length > 0)).toHaveLength(1);
    });
  });
});
