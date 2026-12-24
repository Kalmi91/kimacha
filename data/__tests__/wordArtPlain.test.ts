// The plain set (assets/word-art/plain): the night backdrop cut away, for the light looks. A picture with its own scene has
// no plain file and keeps the rooftop one. The A1 words have a picture in each light look's own style
// (assets/word-art/line, sweet, radio) and no plain one.
import fs from 'node:fs';
import path from 'node:path';
import { lookWordArtFor, WORD_ART } from '../wordArt';
import { WORD_ART_LOOKS } from '../wordArtLooks';
import { WORD_ART_PLAIN } from '../wordArtPlain';

const DIR = path.resolve(__dirname, '..', '..', 'assets', 'word-art', 'plain');
const keys = Object.keys(WORD_ART_PLAIN);
const LOOKS = ['line', 'sweet', 'radio'] as const;
const ownKeys = Object.keys(WORD_ART_LOOKS.line);

describe('data/wordArtPlain.ts', () => {
  it('every entry is a picture of the map, a transparent webp under 20 KB, the folder holds exactly them, under 6 MB', () => {
    const bad: string[] = [];
    let total = 0;
    for (const k of keys) {
      if (!WORD_ART[k]) bad.push(`${k}: no such picture`);
      const buf = fs.readFileSync(path.join(DIR, `${k}.webp`));
      total += buf.length;
      // VP8X header, bit 0x10 = alpha
      if (buf.subarray(8, 16).toString() !== 'WEBPVP8X' || !(buf[20] & 0x10)) bad.push(`${k}: no alpha`);
      if (buf.length > 20 * 1024) bad.push(`${k}: ${buf.length} bytes`);
    }
    expect(bad).toEqual([]);
    expect(fs.readdirSync(DIR).sort()).toEqual(keys.map((k) => `${k}.webp`).sort());
    expect(total).toBeLessThan(6 * 1024 * 1024);
  });

  it('a picture with its own scene keeps it, one with the backdrop gets the plain file, a word without one gets none', () => {
    const scene = Object.keys(WORD_ART).find((k) => !WORD_ART_PLAIN[k] && !WORD_ART_LOOKS.line[k]) as string;
    for (const look of LOOKS) {
      expect(lookWordArtFor(WORD_ART[scene].ids[0], look)).toBe(WORD_ART[scene].source);
      expect(lookWordArtFor(WORD_ART[keys[0]].ids[0], look)).toBe(WORD_ART_PLAIN[keys[0]].source);
      expect(lookWordArtFor(WORD_ART.cat.ids[0], look)).toEqual(WORD_ART_LOOKS[look].cat.source);
      expect(lookWordArtFor('h1', look)).toBeUndefined();
    }
  });

  it('every entry is a getter and asking for one card loads only its own', () => {
    expect(keys.filter((k) => !Object.getOwnPropertyDescriptor(WORD_ART_PLAIN[k], 'source')?.get)).toEqual([]);
    for (const look of LOOKS) expect(ownKeys.filter((k) => !Object.getOwnPropertyDescriptor(WORD_ART_LOOKS[look][k], 'source')?.get)).toEqual([]);
    jest.isolateModules(() => {
      const fresh = require('../wordArt') as typeof import('../wordArt');
      const plain = (require('../wordArtPlain') as typeof import('../wordArtPlain')).WORD_ART_PLAIN;
      const own = (require('../wordArtLooks') as typeof import('../wordArtLooks')).WORD_ART_LOOKS;
      const spy = (art: object, name: string) => {
        const get = jest.fn(() => name as never);
        Object.defineProperty(art, 'source', { get, configurable: true });
        return get;
      };
      const loads = [...keys.map((k) => spy(plain[k], k)), ...LOOKS.flatMap((look) => ownKeys.map((k) => spy(own[look][k], `${look}/${k}`)))];
      const loaded = () => loads.filter((get) => get.mock.calls.length > 0).length;
      expect(fresh.lookWordArtFor('h1', 'line')).toBeUndefined();
      expect(loaded()).toBe(0);
      expect(fresh.lookWordArtFor(fresh.WORD_ART.cat.ids[0], 'sweet')).toBe('sweet/cat');
      expect(loaded()).toBe(1);
      expect(fresh.lookWordArtFor(fresh.WORD_ART[keys[0]].ids[0], 'sweet')).toBe(keys[0]);
      expect(loaded()).toBe(2);
    });
  });
});

describe('data/wordArtLooks.ts', () => {
  it.each(LOOKS)('%s: the same keys as the other looks, every one a picture of the map with its transparent webp of at most 16 KB, no file without a key, no plain one', (look) => {
    const dir = path.resolve(DIR, '..', look);
    const own = Object.keys(WORD_ART_LOOKS[look]);
    expect(own).toEqual(ownKeys);
    expect(own.length).toBeGreaterThanOrEqual(425);
    const bad: string[] = [];
    for (const k of own) {
      if (!WORD_ART[k]) bad.push(`${k}: no such picture`);
      if (WORD_ART_PLAIN[k]) bad.push(`${k}: a plain picture nothing shows`);
      const buf = fs.readFileSync(path.join(dir, `${k}.webp`));
      // lossless webp: signature byte, width and height in 28 bits, then the alpha bit
      if (buf.subarray(8, 16).toString() !== 'WEBPVP8L' || !((buf.readUInt32LE(21) >>> 28) & 1)) bad.push(`${k}: no alpha`);
      if (buf.length > 16 * 1024) bad.push(`${k}: ${buf.length} bytes`);
    }
    expect(bad).toEqual([]);
    expect(fs.readdirSync(dir).sort()).toEqual(own.map((k) => `${k}.webp`).sort());
  });
});
