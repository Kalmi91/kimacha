// The fourth look, A Kitchen radio: its data, its place in the picker and in Settings, its font's letters.
import fs from 'fs';
import path from 'path';

import { ONBOARDING_SKINS, SKINS, SKIN_GROUPS, contrastRatio } from '../Skins';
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

describe('the Kitchen radio look', () => {
  it('has the mockup colours, its own look field, the soft shape and the alternative icons', () => {
    expect(SKINS.radio.look).toBe('radio');
    expect(SKINS.radio.soft).toBeDefined();
    expect(SKINS.radio.tabIcons).toBe('alt');
    expect(SKINS.radio.modes).toEqual(['light', 'dark']);
    expect(SKINS.radio.colors.light).toMatchObject({ bg: '#DCE8E1', paper: '#FFFFFF', ink: '#17332C', mu: '#3F5C54', a: '#1F5A4A', onA: '#FFFFFF', b: '#F2C14E', c: '#A83A2C', border: '#1F5A4A' });
    expect(SKINS.radio.colors.light!.extra).toMatchObject({ progressTrack: '#FFFFFF', progressFill: '#1F5A4A', tabBar: '#1F5A4A' });
    expect(SKINS.radio.shape).toMatchObject({ borderWidth: 2, radius: 12, buttonRadius: 12 });
  });

  it('is drawn in Bitter on the whole screen: bold title and word, regular body', () => {
    expect(SKINS.radio.fonts).toEqual({ title: 'Bitter-Bold', word: 'Bitter-Bold', body: 'Bitter' });
    expect(SKINS.radio.boldAs).toBe('bitter');
  });

  it.each(['Bitter-Regular.ttf', 'Bitter-Bold.ttf'])('%s holds every accented letter', (file) => {
    const has = codePoints(file);
    expect([...'áéíóöőúüűñäÁÉÍÓÖŐÚÜŰÑÄß¿¡'].filter((ch) => !has.has(ch.codePointAt(0)!))).toEqual([]);
  });

  it('ink on the yellow of the active tab, white on the green bar and red "New word" on white are readable', () => {
    const c = SKINS.radio.colors.light!;
    expect(contrastRatio(c.ink, c.b!)).toBeGreaterThanOrEqual(4.5);
    expect(contrastRatio('#FFFFFF', c.extra!.tabBar!)).toBeGreaterThanOrEqual(4.5);
    expect(contrastRatio(c.c!, c.paper)).toBeGreaterThanOrEqual(4.5);
  });

  it('at night everything written is readable, on the bar too', () => {
    const c = SKINS.radio.colors.dark!;
    const x = c.extra!;
    const pairs = [
      ...[c.ink, c.mu, c.a, c.c!, x.wrong, x.success, x.danger, x.warning].flatMap((fg) => [[fg, c.paper], [fg, c.bg]]),
      [c.onA, c.a], [c.onB!, c.b!], [x.onTabBar, x.tabBar],
    ];
    for (const [fg, bg] of pairs) expect({ fg, bg, ok: contrastRatio(fg, bg) >= 4.5 }).toEqual({ fg, bg, ok: true });
  });

  it('has its own night pictures; by day, and in a look without them, the picture stays', () => {
    expect(lookArtFor('radio', 'dark').source).not.toEqual(LOOK_ART.radio.source);
    expect(sadArtFor('radio', 'dark').source).not.toEqual(SAD_ART.radio.source);
    expect(lookArtFor('radio', 'light')).toBe(LOOK_ART.radio);
    expect(sadArtFor('radio', 'light')).toBe(SAD_ART.radio);
    expect(lookArtFor('night', 'dark')).toBe(LOOK_ART.night);
    expect(fs.statSync('assets/looks/radio-shelf-night.webp').size).toBeLessThanOrEqual(20 * 1024);
  });

  it('is fourth in the picker and fourth in the group "New looks"', () => {
    expect(ONBOARDING_SKINS).toEqual(['night', 'vonal', 'edes', 'radio', 'verseny', 'nepi']);
    expect(SKIN_GROUPS[0]).toEqual({ id: 'looks', skins: ['night', 'vonal', 'edes', 'radio', 'verseny', 'nepi'] });
  });

  it('has its picture and its name and "New word" in four languages', () => {
    expect(LOOK_ART.radio.ratio).toBeCloseTo(350 / 172);
    expect([en, es, hu, de].map((l) => l.skins.names.radio)).toEqual(['Kitchen radio', 'Radio de cocina', 'Konyhai rádió', 'Küchenradio']);
    expect([en, es, hu, de].map((l) => l.pcic.newWord)).toEqual(['New word', 'Palabra nueva', 'Új szó', 'Neues Wort']);
  });

  it('the shelf picture is at most 20 KB', () => {
    expect(fs.statSync('assets/looks/radio-shelf.webp').size).toBeLessThanOrEqual(20 * 1024);
  });
});
