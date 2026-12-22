// Emulator, 2026-12-22: on the Sweet new-word card the loop of the "y" in "yo" was cut off flat, below and at the left.
// Android clips a text to its own box, so the box has to hold the whole handwritten font.
import fs from 'fs';
import path from 'path';
import { render, screen } from '@testing-library/react-native';
import { StyleSheet } from 'react-native';

import Colors from '@/constants/Colors';
import SweetWordCard from '@/components/learn/SweetWordCard';
import { grammarColorsFor } from '@/lib/grammarColors';

jest.mock('expo-router', () => ({ router: { push: jest.fn() } }));

/** The font's own line height in ems (hhea ascender - descender over unitsPerEm). */
function emHeight(file: string): number {
  const b = fs.readFileSync(path.join(__dirname, '../../../assets/fonts', file));
  const table = (tag: string) => {
    for (let i = 0; i < b.readUInt16BE(4); i++) {
      if (b.toString('latin1', 12 + i * 16, 16 + i * 16) === tag) return b.readUInt32BE(12 + i * 16 + 8);
    }
    throw new Error(`no ${tag} table`);
  };
  const hhea = table('hhea');
  return (b.readInt16BE(hhea + 4) - b.readInt16BE(hhea + 6)) / b.readUInt16BE(table('head') + 18);
}

it('the handwritten word has room for its descenders and overhanging strokes', async () => {
  await render(
    <SweetWordCard
      sides={{ word: 'yo', translation: 'I' }}
      target="es"
      colors={Colors['edes-light']}
      g={grammarColorsFor('edes-light')}
    />,
  );
  const style = StyleSheet.flatten(screen.getByTestId('intro-word').props.style);
  expect(style.lineHeight / style.fontSize).toBeGreaterThanOrEqual(emHeight('Pacifico-Regular.ttf'));
  expect(style.paddingHorizontal).toBeGreaterThanOrEqual(style.fontSize * 0.1);
});
