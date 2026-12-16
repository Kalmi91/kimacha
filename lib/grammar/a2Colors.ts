// The six mark colours of the A2 lesson texts ({a ..} to {e ..} and {s ..}) per theme and skin. a and b are the skin's own first
// two colours (g.a, g.b, as the first practice lesson uses them), c, e and s come from the skin where it has its own (c, the form
// stem and ending colours), d and the rest from a fixed pair of palettes. Every colour is then moved, only where needed, until its
// text reads at 4.5:1 on the card and on the page background (legibleOn keeps a colour that already does).

import { contrastRatio, legibleOn } from '@/constants/Skins';
import type { GrammarColors } from '@/lib/grammarColors';
import type { Letter } from './a2Markup';

export type MarkColors = Record<Letter, string>;

const DARK: MarkColors = { a: '#F3A6C8', b: '#8CCBE8', c: '#8FDDB4', d: '#E6DC8C', e: '#C4B5F4', s: '#F2C99A' };
const LIGHT: MarkColors = { a: '#BE185D', b: '#0369A1', c: '#15803D', d: '#A16207', e: '#6D28D9', s: '#C2410C' };
const HEX6 = /^#[0-9a-fA-F]{6}$/;
const MIN = 4.5;

export function markColorsFor(g: GrammarColors, dark: boolean): MarkColors {
  const base = dark ? DARK : LIGHT;
  const own: Partial<MarkColors> = { a: g.a, b: g.b, c: g.c, e: g.extra.formEnding, s: g.extra.formStem };
  const taken = new Set<string>([g.a.toLowerCase(), g.b.toLowerCase()]);
  const out = {} as MarkColors;
  for (const k of ['a', 'b', 'c', 'd', 'e', 's'] as const) {
    const mine = own[k];
    // a colour of the skin counts only when it is a plain hex and not the same as another one already taken
    const pick = mine && HEX6.test(mine) && (k === 'a' || k === 'b' || !taken.has(mine.toLowerCase())) ? mine : base[k];
    taken.add(pick.toLowerCase());
    let c = pick;
    for (let i = 0; i < 3; i++) c = legibleOn(legibleOn(c, g.paper, MIN), g.bg, MIN);
    out[k] = c;
  }
  return out;
}

/** The empty part of a button or of the bar: the skin's own, else its border colour, else (the label would not read on it) a plain grey. */
export function meterTrack(own: string | undefined, border: string, text: string): string {
  if (own) return own;
  if (!HEX6.test(border) || !HEX6.test(text) || contrastRatio(text, border) >= 4.5) return border;
  return contrastRatio(text, '#D4D4D8') >= 4.5 ? '#D4D4D8' : '#3F3F46';
}

/** The two accents of a skin without its own progress pair, the warmer one first: the fill goes from pink to blue in every skin. */
export function meterPair(x: string, y: string): [string, string] {
  const warmth = (hex: string) => parseInt(hex.slice(1, 3), 16) - parseInt(hex.slice(5, 7), 16);
  return warmth(y) > warmth(x) ? [y, x] : [x, y];
}
