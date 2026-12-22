// 2026-12-22, pictures: "la / manzana" and "el / hueso" stood in two very large lines on a 390 px phone.
// The article stays in one line with its word; only a long pair may use two, and a word is never broken.
import fs from 'fs';
import path from 'path';
import { render, screen } from '@testing-library/react-native';
import { StyleSheet } from 'react-native';

import Colors from '@/constants/Colors';
import LineWordCard from '@/components/learn/LineWordCard';
import NightWordCard from '@/components/learn/NightWordCard';
import RadioWordCard from '@/components/learn/RadioWordCard';
import SweetWordCard from '@/components/learn/SweetWordCard';
import { grammarColorsFor } from '@/lib/grammarColors';

let mockWindow = { width: 390, height: 844, scale: 1, fontScale: 1 };
jest.mock('react-native/Libraries/Utilities/useWindowDimensions', () => ({ __esModule: true, default: () => mockWindow }));
jest.mock('expo-router', () => ({ router: { push: jest.fn() } }));

/** The width of `text` in ems, from the advance widths of the font file. */
function ems(file: string) {
  const b = fs.readFileSync(path.join(__dirname, '../../../assets/fonts', file));
  const table = (tag: string) => {
    for (let i = 0; i < b.readUInt16BE(4); i++) {
      if (b.toString('latin1', 12 + i * 16, 16 + i * 16) === tag) return b.readUInt32BE(12 + i * 16 + 8);
    }
    throw new Error(`no ${tag} table`);
  };
  const cmap = table('cmap');
  const glyph = (c: number) => {
    for (let t = 0; t < b.readUInt16BE(cmap + 2); t++) {
      const at = cmap + b.readUInt32BE(cmap + 4 + t * 8 + 4);
      if (b.readUInt16BE(at) !== 4) continue;
      const n = b.readUInt16BE(at + 6) / 2;
      for (let s = 0; s < n; s++) {
        const start = b.readUInt16BE(at + 16 + n * 2 + s * 2);
        if (c < start || c > b.readUInt16BE(at + 14 + s * 2)) continue;
        const delta = b.readUInt16BE(at + 16 + n * 4 + s * 2);
        const offsetAt = at + 16 + n * 6 + s * 2;
        const offset = b.readUInt16BE(offsetAt);
        const g = offset ? b.readUInt16BE(offsetAt + offset + (c - start) * 2) : c;
        return !offset || g ? (g + delta) & 0xffff : 0;
      }
    }
    return 0;
  };
  const hmtx = table('hmtx');
  const metrics = b.readUInt16BE(table('hhea') + 34);
  const upm = b.readUInt16BE(table('head') + 18);
  return (text: string) => [...text].reduce((sum, ch) => sum + b.readUInt16BE(hmtx + Math.min(glyph(ch.codePointAt(0)!), metrics - 1) * 4), 0) / upm;
}

const column = (w: number) => Math.min(w, 440);
// `room` = what each card leaves for the word; Night is drawn with the system font (about 0.55 em a letter).
const LOOKS = [
  { id: 'vonal', scheme: 'vonal-light', Card: LineWordCard, width: ems('Jost-Regular.ttf'), room: (w: number) => column(w) - 108 },
  { id: 'edes', scheme: 'edes-light', Card: SweetWordCard, width: ems('Pacifico-Regular.ttf'), room: (w: number) => column(w) - 158 },
  { id: 'radio', scheme: 'radio-light', Card: RadioWordCard, width: ems('Bitter-Bold.ttf'), room: (w: number) => column(w) - 150 },
  { id: 'night', scheme: 'night-dark', Card: NightWordCard, width: (t: string) => t.length * 0.55, room: (w: number) => Math.min(w - 40, 440) - 106 },
] as const;

async function sizeOf(look: (typeof LOOKS)[number], word: string, width: number, fontScale = 1): Promise<number> {
  mockWindow = { width, height: 844, scale: 1, fontScale };
  const view = await render(
    <look.Card sides={{ word, translation: 'x' }} target="es" colors={Colors[look.scheme]} g={grammarColorsFor(look.scheme)} />,
  );
  const size = StyleSheet.flatten(screen.getByTestId('intro-word').props.style).fontSize as number;
  await view.unmount();
  return size;
}

describe.each(LOOKS)('$id new-word card', (look) => {
  it.each([360, 390, 412])('keeps the article and its word in one line at %i px', async (width) => {
    for (const word of ['la manzana', 'el hueso', 'el conejo', 'az anya']) {
      const size = await sizeOf(look, word, width);
      expect({ word, fits: look.width(word) * size <= look.room(width) }).toEqual({ word, fits: true });
    }
  });

  it.each([1, 2])('never breaks inside a word at font size %i', async (fontScale) => {
    for (const width of [360, 390, 412]) {
      for (const word of ['la manzana', 'el hueso', 'el conejo', 'az anya', 'el restaurante', 'viszontlátásra']) {
        const size = await sizeOf(look, word, width, fontScale);
        const widest = Math.max(...word.split(' ').map(look.width));
        expect({ word, width, fits: widest * size * fontScale <= look.room(width) }).toEqual({ word, width, fits: true });
      }
    }
  });
});
