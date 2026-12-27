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
import { fitLookWord } from '@/components/learn/wordCardParts';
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

// Emulator, 2026-12-27: "NEM ÉRTEM / ÉN NEM ÉRTEM" filled the Race day card with four lines, the translation was behind the buttons.
it('a pair of phrases is smaller than one phrase, a short pair is not', () => {
  const size = (word: string) => fitLookWord(word, 64, 230, 0.58, 1, 0.5);
  for (const pair of ['nem értem / én nem értem', 'hogy vagy? / hogy van?', 'vagyok / én vagyok']) expect(size(pair)).toBe(38);
  expect(size('lát / látni')).toBeGreaterThan(38);
});
