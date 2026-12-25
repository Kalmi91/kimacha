// The three looks (E Rooftop night, H One line, D Sweet): their data, the start look of a new user,
// the first-start picker list and the Settings groups.
import {
  DEFAULT_SKIN,
  ONBOARDING_SKINS,
  SKINS,
  SKIN_GROUPS,
  SKIN_IDS,
  START_SKIN,
  contrastRatio,
  type SkinId,
} from '../Skins';
import de from '@/lib/i18n/de';
import en from '@/lib/i18n/en';
import es from '@/lib/i18n/es';
import hu from '@/lib/i18n/hu';

const LOOKS = ['night', 'vonal', 'edes'] as const;

describe('the three looks', () => {
  it('each has its look field, the soft shape and the alternative tab icons', () => {
    expect(LOOKS.map((id) => SKINS[id].look)).toEqual(['night', 'line', 'sweet']);
    for (const id of LOOKS) {
      expect(SKINS[id].soft).toBeDefined();
      expect(SKINS[id].tabIcons).toBe('alt');
    }
  });

  it('One line (light and dark) and Sweet (light only), with the mockup colours (Sweet text in Lexend: Fredoka has no ő ű)', () => {
    expect(SKINS.vonal.modes).toEqual(['light', 'dark']);
    expect(SKINS.edes.modes).toEqual(['light']);
    expect(SKINS.vonal.colors.light).toMatchObject({ bg: '#FFFFFF', paper: '#FFFFFF', ink: '#15171C', mu: '#5B6069', a: '#15171C', onA: '#FFFFFF', border: '#E6E7EA' });
    expect(SKINS.edes.colors.light).toMatchObject({ bg: '#FFD3E4', paper: '#FFFFFF', ink: '#5A1238', mu: '#8A3F66', a: '#B5135B', onA: '#FFFFFF', b: '#FF8DB8', c: '#E3D0FF' });
    expect(SKINS.vonal.fonts).toEqual({ title: 'Jost', word: 'Jost', body: 'Jost' });
    expect(SKINS.edes.fonts).toEqual({ title: 'Lexend', word: 'Pacifico', body: 'Lexend' });
  });

  it('the red of One line is readable as a fill with white text', () => {
    const c = SKINS.vonal.colors.light!;
    expect(contrastRatio(c.onB!, c.b!)).toBeGreaterThanOrEqual(4.5);
  });

  it('One line at night keeps the red of the pictures, readable as text on the ground and as a fill', () => {
    const { light, dark } = SKINS.vonal.colors;
    expect(dark!.b).toBe(light!.b);
    expect(contrastRatio(dark!.b!, dark!.bg)).toBeGreaterThanOrEqual(4.5);
    expect(contrastRatio(dark!.onB!, dark!.b!)).toBeGreaterThanOrEqual(4.5);
  });

  it('old looks have no look field', () => {
    for (const id of SKIN_IDS.filter((i) => ![...LOOKS, 'radio'].includes(i))) {
      expect({ id, look: SKINS[id].look }).toEqual({ id, look: undefined });
    }
  });

  it('a new user starts in Rooftop night; a user who never chose still falls back to Neo-brutal', () => {
    expect(START_SKIN).toBe('night');
    expect(DEFAULT_SKIN).toBe('brutal');
  });

  it('the first-start picker offers exactly E, H, D, A', () => {
    expect(ONBOARDING_SKINS).toEqual(['night', 'vonal', 'edes', 'radio']);
  });

  it('the first Settings group is the four new looks, and the groups hold every skin once', () => {
    expect(SKIN_GROUPS[0]).toEqual({ id: 'looks', skins: ['night', 'vonal', 'edes', 'radio'] });
    const flat: SkinId[] = SKIN_GROUPS.flatMap((g) => g.skins);
    expect([...flat].sort()).toEqual([...SKIN_IDS].sort());
    for (const group of SKIN_GROUPS) for (const id of group.skins) expect(SKINS[id].group).toBe(group.id);
  });

  it('names and the group title in all four languages', () => {
    expect([en, es, hu, de].map((l) => l.skins.names.vonal)).toEqual(['One line', 'Una línea', 'Egyetlen vonal', 'Eine Linie']);
    expect([en, es, hu, de].map((l) => l.skins.names.edes)).toEqual(['Sweet', 'Dulce', 'Édes', 'Süß']);
    expect([en, es, hu, de].map((l) => l.skins.groups.looks)).toEqual(['New looks', 'Aspectos nuevos', 'Új kinézetek', 'Neue Looks']);
  });
});
