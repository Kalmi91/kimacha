// The font files of the three looks hold every accented letter of the four languages (most web users learn Hungarian).
import fs from 'fs';
import path from 'path';

import { SKINS } from '../Skins';

const FILES: Record<string, string> = {
  Jost: 'Jost-Regular.ttf',
  'Jost-Bold': 'Jost-Bold.ttf',
  Lexend: 'Lexend-Regular.ttf',
  Pacifico: 'Pacifico-Regular.ttf',
};
const LETTERS = 'áéíóöőúüűñäÁÉÍÓÖŐÚÜŰÑÄß¿¡';

/** The code points of a TrueType file's cmap (formats 4 and 12). */
function codePoints(file: string): Set<number> {
  const b = fs.readFileSync(path.join(__dirname, '../../assets/fonts', file));
  let cmap = 0;
  for (let i = 0; i < b.readUInt16BE(4); i++) {
    if (b.toString('latin1', 12 + i * 16, 16 + i * 16) === 'cmap') cmap = b.readUInt32BE(12 + i * 16 + 8);
  }
  const out = new Set<number>();
  for (let t = 0; t < b.readUInt16BE(cmap + 2); t++) {
    const at = cmap + b.readUInt32BE(cmap + 4 + t * 8 + 4);
    const format = b.readUInt16BE(at);
    if (format === 4) {
      const n = b.readUInt16BE(at + 6) / 2;
      for (let s = 0; s < n; s++) {
        const end = b.readUInt16BE(at + 14 + s * 2);
        const start = b.readUInt16BE(at + 16 + n * 2 + s * 2);
        const delta = b.readUInt16BE(at + 16 + n * 4 + s * 2);
        const offsetAt = at + 16 + n * 6 + s * 2;
        const offset = b.readUInt16BE(offsetAt);
        for (let c = start; c <= end && c !== 0xffff; c++) {
          let glyph = offset ? b.readUInt16BE(offsetAt + offset + (c - start) * 2) : c;
          if (!offset || glyph) glyph = (glyph + delta) & 0xffff;
          if (glyph) out.add(c);
        }
      }
    } else if (format === 12) {
      for (let g = 0; g < b.readUInt32BE(at + 12); g++) {
        for (let c = b.readUInt32BE(at + 16 + g * 12); c <= b.readUInt32BE(at + 20 + g * 12); c++) out.add(c);
      }
    }
  }
  return out;
}

it('the title, word and body font of each of the three looks holds every accented letter', () => {
  for (const id of ['night', 'vonal', 'edes'] as const) {
    for (const [role, name] of Object.entries(SKINS[id].fonts)) {
      if (!name) continue; // the system font
      const has = codePoints(FILES[name] ?? `${name}.ttf`);
      const missing = [...LETTERS].filter((ch) => !has.has(ch.codePointAt(0)!)).join('');
      expect({ id, role, name, missing }).toEqual({ id, role, name, missing: '' });
    }
  }
});

it.each(['Jost-Bold', 'Lexend-SemiBold'])('the bold face %s holds them too', (name) => {
  const has = codePoints(FILES[name] ?? `${name}.ttf`);
  expect([...LETTERS].filter((ch) => !has.has(ch.codePointAt(0)!))).toEqual([]);
});
