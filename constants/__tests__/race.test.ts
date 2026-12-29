// The fifth look, B Race day: its data, its pictures and its font's letters.
import fs from 'fs';
import path from 'path';

import { SKINS, contrastRatio } from '../Skins';
import { LOOK_ART, SAD_ART, lookArtFor, sadArtFor } from '../lookArt';
import de from '@/lib/i18n/de';
import en from '@/lib/i18n/en';
import es from '@/lib/i18n/es';
import hu from '@/lib/i18n/hu';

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

describe('the Race day look', () => {
  it('has the colours of the voted design, its own look field and slanted buttons', () => {
    expect(SKINS.verseny).toMatchObject({ look: 'race', tabIcons: 'alt', boldAs: 'barlow', modes: ['light', 'dark'] });
    expect(SKINS.verseny.colors.light).toMatchObject({ bg: '#C9CED6', ink: '#0E1116', a: '#FF5A1F', onA: '#0E1116' });
    expect(SKINS.verseny.colors.light!.extra).toMatchObject({ tabBar: '#0E1116', panel: '#0E1116', progressFill: '#FF5A1F' });
    expect(SKINS.verseny.shape.slant).toBeGreaterThan(0);
  });

  it.each(['light', 'dark'] as const)('%s: the word panel, the bar, the buttons and the wrong answer are readable', (mode) => {
    const c = SKINS.verseny.colors[mode]!;
    const x = c.extra!;
    const pairs = [[x.onPanel, x.panel], [x.panelMu, x.panel], [x.onTabBar, x.tabBar], [c.onA, c.a], [c.onB!, c.b!], [x.wrong, c.paper], [x.wrong, c.bg], [c.mu, x.feedbackPaper]];
    for (const [fg, bg] of pairs) expect({ fg, bg, ok: contrastRatio(fg, bg) >= 4.5 }).toEqual({ fg, bg, ok: true });
  });

  it.each(['Medium', 'Bold', 'ExtraBold'])('Barlow Condensed %s italic holds every accented letter', (weight) => {
    const has = codePoints(`BarlowCondensed-${weight}Italic.ttf`);
    expect([...'áéíóöőúüűñäÁÉÍÓÖŐÚÜŰÑÄß¿¡'].filter((ch) => !has.has(ch.codePointAt(0)!))).toEqual([]);
  });

  it('has its own car by day and by night, each at most 20 KB', () => {
    expect(lookArtFor('race', 'light')).toBe(LOOK_ART.race);
    expect(sadArtFor('race', 'light')).toBe(SAD_ART.race);
    expect(lookArtFor('race', 'dark').source).not.toEqual(LOOK_ART.race.source);
    expect(sadArtFor('race', 'dark').source).not.toEqual(SAD_ART.race.source);
    for (const f of ['race-car', 'race-car-night', 'sad-race', 'sad-race-night']) expect(fs.statSync(`assets/looks/${f}.webp`).size).toBeLessThanOrEqual(20 * 1024);
  });

  it('has its name in four languages', () => {
    expect([en, es, hu, de].map((l) => l.skins.names.verseny)).toEqual(['Race day', 'Día de carreras', 'Versenynap', 'Renntag']);
  });
});
