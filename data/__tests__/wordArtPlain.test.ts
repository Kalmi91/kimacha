// The plain set (assets/word-art/plain): the night backdrop cut away, for the light looks. A picture with its own scene has
// no plain file and keeps the rooftop one.
import fs from 'node:fs';
import path from 'node:path';
import { plainWordArtFor, WORD_ART } from '../wordArt';
import { WORD_ART_PLAIN } from '../wordArtPlain';

const DIR = path.resolve(__dirname, '..', '..', 'assets', 'word-art', 'plain');
const keys = Object.keys(WORD_ART_PLAIN);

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
    expect(WORD_ART_PLAIN.cinema).toBeUndefined();
    expect(plainWordArtFor(WORD_ART.cinema.ids[0])).toBe(WORD_ART.cinema.source);
    expect(plainWordArtFor(WORD_ART.bone.ids[0])).toBe(WORD_ART_PLAIN.bone.source);
    expect(plainWordArtFor('h1')).toBeUndefined();
  });

  it('every entry is a getter and asking for one card loads only its own', () => {
    expect(keys.filter((k) => !Object.getOwnPropertyDescriptor(WORD_ART_PLAIN[k], 'source')?.get)).toEqual([]);
    jest.isolateModules(() => {
      const fresh = require('../wordArt') as typeof import('../wordArt');
      const plain = (require('../wordArtPlain') as typeof import('../wordArtPlain')).WORD_ART_PLAIN;
      const loads = keys.map((k) => {
        const get = jest.fn(() => k as never);
        Object.defineProperty(plain[k], 'source', { get, configurable: true });
        return get;
      });
      expect(fresh.plainWordArtFor('h1')).toBeUndefined();
      expect(loads.filter((get) => get.mock.calls.length > 0)).toHaveLength(0);
      expect(fresh.plainWordArtFor(fresh.WORD_ART.cat.ids[0])).toBe('cat');
      expect(loads.filter((get) => get.mock.calls.length > 0)).toHaveLength(1);
    });
  });
});
