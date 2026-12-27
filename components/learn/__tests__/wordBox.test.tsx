// Emulator, 2026-12-27 (4.3.6): in a box of exactly its own width the word lost its last part, "a víz" was only "a".
// On every new-word card the word and the example take more room than their own width.
import { render, screen } from '@testing-library/react-native';
import { StyleSheet } from 'react-native';

import Colors from '@/constants/Colors';
import FolkWordCard from '@/components/learn/FolkWordCard';
import LineWordCard from '@/components/learn/LineWordCard';
import NightWordCard from '@/components/learn/NightWordCard';
import RaceWordCard from '@/components/learn/RaceWordCard';
import RadioWordCard from '@/components/learn/RadioWordCard';
import SweetWordCard from '@/components/learn/SweetWordCard';
import { grammarColorsFor } from '@/lib/grammarColors';

jest.mock('expo-router', () => ({ router: { push: jest.fn() } }));

const CARDS = { Folk: FolkWordCard, Line: LineWordCard, Night: NightWordCard, Race: RaceWordCard, Radio: RadioWordCard, Sweet: SweetWordCard };

it.each(Object.entries(CARDS))('%s: the word and the example grow beyond their own width', async (look, Card) => {
  const sides = { word: 'a víz', translation: 'water', example: { text: 'Kérek vizet.', translation: 'Water, please.' } };
  await render(<Card sides={sides} target="hu" colors={Colors['edes-light']} g={grammarColorsFor('edes-light')} />);
  // the example of One line is alone in a column that takes the free width
  for (const id of look === 'Line' ? ['intro-word'] : ['intro-word', 'intro-example']) {
    const { flex, flexGrow } = StyleSheet.flatten(screen.getByTestId(id).props.style);
    expect(flex ?? flexGrow ?? 0).toBeGreaterThan(0);
  }
});
