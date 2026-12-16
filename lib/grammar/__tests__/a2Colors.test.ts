import Colors, { isDarkTheme } from '@/constants/Colors';
import { contrastRatio } from '@/lib/contrast';
import { grammarColorsFor } from '@/lib/grammarColors';
import type { ThemeKey } from '@/lib/ThemeContext';
import { markColorsFor, meterPair, meterTrack } from '../a2Colors';

describe('the mark colours of the A2 lessons', () => {
  const themes = Object.keys(Colors) as ThemeKey[];

  it('covers every theme and skin of the app', () => {
    expect(themes.length).toBeGreaterThan(20);
  });

  it.each(themes)('%s: every colour reads at 4.5:1 on the card and on the page background', (theme) => {
    const g = grammarColorsFor(theme);
    const colors = markColorsFor(g, isDarkTheme(theme));
    for (const [letter, hex] of Object.entries(colors)) {
      expect({ theme, letter, onCard: contrastRatio(hex, g.paper) >= 4.5, onPage: contrastRatio(hex, g.bg) >= 4.5 }).toEqual({
        theme,
        letter,
        onCard: true,
        onPage: true,
      });
    }
  });

  it('keeps the skin\'s own first two colours where they already read', () => {
    const g = grammarColorsFor('night-dark' as ThemeKey);
    const c = markColorsFor(g, true);
    if (contrastRatio(g.a, g.paper) >= 4.5 && contrastRatio(g.a, g.bg) >= 4.5) expect(c.a).toBe(g.a);
    if (contrastRatio(g.b, g.paper) >= 4.5 && contrastRatio(g.b, g.bg) >= 4.5) expect(c.b).toBe(g.b);
  });

  it('gives six colours that differ from each other in a theme', () => {
    for (const theme of ['light', 'dark'] as ThemeKey[]) {
      const g = grammarColorsFor(theme);
      expect(new Set(Object.values(markColorsFor(g, isDarkTheme(theme)))).size).toBe(6);
    }
  });
});

describe('the empty exercise button', () => {
  it.each(Object.keys(Colors) as ThemeKey[])('%s: the label reads at 4.5:1 on the empty button, or the skin has its own track', (theme) => {
    const c = Colors[theme];
    const own = grammarColorsFor(theme).extra.progressTrack;
    const track = meterTrack(own, c.border, c.text);
    if (own) expect(track).toBe(own);
    else if (/^#[0-9a-fA-F]{6}$/.test(track)) expect(contrastRatio(c.text, track)).toBeGreaterThanOrEqual(4.5);
  });
});

it('the fill starts with the pink accent and ends with the blue one, whichever the skin names first', () => {
  expect(meterPair('#22D3EE', '#EC4899')).toEqual(['#EC4899', '#22D3EE']);
  expect(meterPair('#EC4899', '#22D3EE')).toEqual(['#EC4899', '#22D3EE']);
});
