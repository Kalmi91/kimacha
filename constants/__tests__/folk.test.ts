// The sixth look, C Folk night: its data and its pictures.
import fs from 'fs';

import { SKINS, contrastRatio } from '../Skins';
import { LOOK_ART, SAD_ART, lookArtFor, sadArtFor } from '../lookArt';
import de from '@/lib/i18n/de';
import en from '@/lib/i18n/en';
import es from '@/lib/i18n/es';
import hu from '@/lib/i18n/hu';

describe('the Folk night look', () => {
  it('has the colours and the fonts of the voted design, and only a dark mode', () => {
    expect(SKINS.nepi).toMatchObject({ look: 'folk', tabIcons: 'alt', boldAs: 'karla', modes: ['dark'], fonts: { title: 'YesevaOne', word: 'YesevaOne', body: 'Karla' } });
    expect(SKINS.nepi.colors.dark).toMatchObject({ bg: '#0C2B26', ink: '#FFF3E0', b: '#F6B93B', extra: { tabBar: '#081F1B', progressFill: '#E8384F' } });
  });

  it('every text colour is readable on its ground', () => {
    const c = SKINS.nepi.colors.dark!;
    const x = c.extra!;
    const pairs = [[c.ink, c.paper], [c.mu, c.bg], [c.mu, c.paper], [c.mu, x.feedbackPaper], [c.onA, c.a], [c.onB!, c.b!], [c.b!, c.bg], [x.onTabBar, x.tabBar], ...[x.wrong, x.danger, x.success, x.warning].flatMap((t) => [[t, c.bg], [t, c.paper]])];
    for (const [fg, bg] of pairs) expect({ fg, bg, ok: contrastRatio(fg, bg) >= 4.5 }).toEqual({ fg, bg, ok: true });
  });

  it('has its own garland and its own sad flower, each at most 20 KB', () => {
    expect(lookArtFor('folk', 'dark')).toBe(LOOK_ART.folk);
    expect(sadArtFor('folk', 'dark')).toBe(SAD_ART.folk);
    for (const f of ['folk-garland', 'sad-folk']) expect(fs.statSync(`assets/looks/${f}.webp`).size).toBeLessThanOrEqual(20 * 1024);
  });

  it('has its name in four languages', () => {
    expect([en, es, hu, de].map((l) => l.skins.names.nepi)).toEqual(['Folk night', 'Noche folclórica', 'Népi éjszaka', 'Volkskunst bei Nacht']);
  });
});
