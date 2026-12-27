// A typed word that is another card's right word (same translation) is found on the real Hungarian deck.
import { PCIC_LEVELS, pcicItemsForLevel, setPcicTarget, type PcicItem } from '@/data/pcic';
import { gradePcicAnswer, pcicAlternatives, suggestedGrade } from '@/lib/pcicMatch';
import { otherCardWord } from '../otherCardWord';

type Prompt = 'en' | 'es';
const deck = (prompt: Prompt): PcicItem[] => {
  setPcicTarget('hu', prompt);
  return PCIC_LEVELS.flatMap((level) => pcicItemsForLevel(level));
};
const find = (prompt: Prompt, typed: string, id: string, strict = false) =>
  otherCardWord(typed, deck(prompt).find((i) => i.id === id)!, prompt, 'hu', strict);

describe.each(['en', 'es'] as const)('prompt %s', (prompt) => {
  it('finds megbízik on the bízik card', () => {
    expect(find(prompt, 'megbízik', 'h21679')).toContain('megbízik');
  });

  it("never reports the card's own word", () => {
    expect(find(prompt, 'bízik', 'h21679')).toBeNull();
    expect(find(prompt, 'hideg', 'h6159')).toBeNull();
  });

  it('does not find a word with another translation', () => {
    expect(find(prompt, 'ritkán', 'h21679')).toBeNull();
  });
});

it('finds elvétve on ritkán where the translations are the same', () => {
  expect(find('en', 'elvétve', 'h9852')).toBe('elvétve');
  expect(find('es', 'elvétve', 'h9852')).toBeNull(); // "rara vez" and "muy de vez en cuando"
});

it('finds tud on the ismer card: "to know" is one of the meanings of "to know, can"', () => {
  expect(find('en', 'tud', 'h20025')).toBe('tud');
});

it('keeps the parentheses of the prompt in the comparison', () => {
  expect(find('en', 'a nátha', 'h6159')).toBeNull(); // "cold" and "cold (illness)"
  expect(find('es', 'vizet', 'h6160')).toBeNull(); // "el agua" and "el agua (objeto directo)"
});

it('follows strictAccents for a missing accent', () => {
  expect(find('en', 'elvetve', 'h9852', false)).toBe('elvétve');
  expect(find('en', 'elvetve', 'h9852', true)).toBeNull();
});

it('does nothing for another target language', () => {
  const item = deck('en').find((i) => i.id === 'h21679')!;
  expect(otherCardWord('megbízik', item, 'en', 'es', false)).toBeNull();
});

const meanings = (text: string) => text.split(/ \/ |[,;] (?![^(]*\))/)
  .map((a) => a.normalize('NFC').toLowerCase().replace(/[.,;:!?¡¿"'„“”‘’()]/g, (c) => (c === '(' || c === ')' ? c : '')).trim())
  .filter(Boolean);

it.each(['en', 'es'] as const)('deck-wide, prompt %s: the other card\'s word is never a plain miss', (prompt) => {
  const items = deck(prompt);
  const groups = new Map<string, PcicItem[]>();
  for (const item of items) for (const m of meanings(item[prompt]!)) groups.set(m, [...(groups.get(m) ?? []), item]);
  const misses: string[] = [];
  for (const [meaning, group] of groups) {
    for (const card of group) {
      if (card.kind === 'sentence') continue;
      for (const other of group) {
        if (other.id === card.id) continue;
        const typed = pcicAlternatives(other.hu!)[0];
        if (suggestedGrade(gradePcicAnswer(typed, card.hu!, false, 'hu')) === 'good') continue;
        if (otherCardWord(typed, card, prompt, 'hu', false) === null) misses.push(`${meaning}: ${card.id} ${card.hu} <- ${other.id} ${typed}`);
      }
    }
  }
  expect(misses).toEqual([]);
}, 120000);
