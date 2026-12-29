// The word pictures of the light looks (assets/word-art/line, sweet, radio, race, folk): each look has its own drawings, made in its own
// style, and shows only those. The sets grow on their own, so their keys may differ.
import fs from 'node:fs';
import path from 'node:path';
import { ownWordArtFor, WORD_ART } from '../wordArt';
import { WORD_ART_LOOKS } from '../wordArtLooks';

const DIR = path.resolve(__dirname, '..', '..', 'assets', 'word-art');
const LOOKS = ['line', 'sweet', 'radio', 'race', 'folk'] as const;

describe('data/wordArtLooks.ts', () => {
  it.each(LOOKS)('%s: every key is a picture of the map with its own webp of at most 16 KB, no file without a key', (look) => {
    const own = Object.keys(WORD_ART_LOOKS[look]);
    expect(own.length).toBeGreaterThanOrEqual(1262);
    const bad: string[] = [];
    // a look's pictures may be split into numbered folders (see data/wordArt.ts)
    const files = (fs.readdirSync(path.join(DIR, look), { recursive: true }) as string[]).filter((f) => f.endsWith('.webp'));
    const fileOf = new Map(files.map((f) => [path.basename(f, '.webp'), f]));
    for (const k of own) {
      if (!WORD_ART[k]) bad.push(`${k}: no such picture`);
      const file = fileOf.get(k);
      if (!file) {
        bad.push(`${k}: no file`);
        continue;
      }
      const buf = fs.readFileSync(path.join(DIR, look, file));
      // lossless webp: signature byte, width and height in 28 bits, then the alpha bit; Race day's
      // pictures bring their own ground, so they are not transparent
      if (buf.subarray(8, 16).toString() !== 'WEBPVP8L' || !!((buf.readUInt32LE(21) >>> 28) & 1) === (look === 'race')) bad.push(`${k}: wrong kind of webp`);
      if (buf.length > 16 * 1024) bad.push(`${k}: ${buf.length} bytes`);
    }
    expect(bad).toEqual([]);
    expect(files.map((f) => path.basename(f, '.webp')).sort()).toEqual([...own].sort());
  });

  it.each([['One line', 'line'], ['Sweet', 'sweet'], ['Kitchen radio', 'radio'], ['Race day', 'race'], ['Folk night', 'folk']] as const)('%s has its own drawing for every picture of the map', (_, look) => {
    expect(Object.keys(WORD_ART).filter((k) => !WORD_ART_LOOKS[look][k])).toEqual([]);
  });

  it('a look shows its own drawing or none, never the picture of another look', () => {
    for (const look of LOOKS) {
      const wrong = Object.keys(WORD_ART).filter((k) => ownWordArtFor(WORD_ART[k].ids[0], look) !== WORD_ART_LOOKS[look][k]?.source);
      expect(wrong).toEqual([]);
      expect(ownWordArtFor('h1', look)).toBeUndefined();
    }
  });

  it('every entry is a getter and asking for one card loads only its own', () => {
    for (const look of LOOKS) {
      const art = WORD_ART_LOOKS[look];
      expect(Object.keys(art).filter((k) => !Object.getOwnPropertyDescriptor(art[k], 'source')?.get)).toEqual([]);
    }
    jest.isolateModules(() => {
      const fresh = require('../wordArt') as typeof import('../wordArt');
      const own = (require('../wordArtLooks') as typeof import('../wordArtLooks')).WORD_ART_LOOKS;
      const loads = LOOKS.flatMap((look) => Object.keys(own[look]).map((k) => {
        const get = jest.fn(() => `${look}/${k}` as never);
        Object.defineProperty(own[look][k], 'source', { get, configurable: true });
        return get;
      }));
      const loaded = () => loads.filter((get) => get.mock.calls.length > 0).length;
      expect(fresh.ownWordArtFor('h1', 'line')).toBeUndefined();
      expect(loaded()).toBe(0);
      expect(fresh.ownWordArtFor(fresh.WORD_ART.cat.ids[0], 'sweet')).toBe('sweet/cat');
      expect(loaded()).toBe(1);
    });
  });
});
