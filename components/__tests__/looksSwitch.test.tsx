// The switch in the four looks: its knob is seen on the filled track, switched on or off. An old look keeps its ink knob.
import { render, waitFor } from '@testing-library/react-native';
import { StyleSheet, type ViewStyle } from 'react-native';
import type { ReactTestInstance } from 'react-test-renderer';

import { BrutalSwitch } from '@/components/grammar/Brutal';
import { SKINS, contrastRatio, type SkinId } from '@/constants/Skins';
import { getDb } from '@/lib/database';
import { ThemeProvider } from '@/lib/ThemeContext';
import { makeFlush } from '@/test-utils/flush';

const flush = makeFlush(6);

async function colors(skin: SkinId, value: boolean) {
  await getDb().setGrammarPalette('brand');
  await getDb().setSkin(skin);
  const view = render(<ThemeProvider><BrutalSwitch testID="sw" value={value} /></ThemeProvider>);
  await flush();
  const track = await waitFor(() => view.getByTestId('sw'));
  const of = (node: ReactTestInstance) => (StyleSheet.flatten(node.props.style) as ViewStyle).backgroundColor as string;
  const pair = { track: of(track), knob: of(track.children[0] as ReactTestInstance) };
  view.unmount();
  return pair;
}

it.each(['vonal', 'edes', 'radio', 'verseny', 'nepi'] as const)('%s: the knob is seen on and off', async (skin) => {
  for (const value of [true, false]) {
    const { track, knob } = await colors(skin, value);
    expect(contrastRatio(knob, track)).toBeGreaterThanOrEqual(4.5);
  }
});

it.each(['night', 'brutal'] as const)('%s: the knob stays the ink colour', async (skin) => {
  const { knob } = await colors(skin, true);
  expect(Object.values(SKINS[skin].colors).map((c) => c!.ink)).toContain(knob);
});
