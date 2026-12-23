// Every card of the Hungarian deck: the right word typed without accents, in capitals, without the bracketed gloss is
// accepted with the accent switch off.
import { pcicItemsForLevel, PCIC_LEVELS, setPcicTarget } from '@/data/pcic';
import { strictAnswerMatch } from '../answerMatch';

const bare = (s: string) => s.replace(/\s*\([^)]*\)/g, ' ').replace(/\s+/g, ' ').trim();
const fold = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toUpperCase();

it.each(['en', 'es', 'de'])('%s → hu: every alternative of every card is accepted, nothing and punctuation are not', (source) => {
  setPcicTarget('hu', source);
  const items = PCIC_LEVELS.flatMap((level) => pcicItemsForLevel(level));
  expect(items.length).toBeGreaterThan(500);
  const refused: string[] = [];
  const takenEmpty: string[] = [];
  for (const item of items) {
    const word = item.hu!;
    for (const branch of word.split(' / ').map(bare).filter(Boolean)) {
      if (!strictAnswerMatch(fold(branch), word, { lang: 'hu', strictAccents: false })) refused.push(`${item.id}: "${fold(branch)}" for "${word}"`);
    }
    for (const empty of ['', '   ', '?!.']) if (strictAnswerMatch(empty, word, { lang: 'hu', strictAccents: false })) takenEmpty.push(`${item.id}: "${empty}"`);
  }
  expect(refused).toEqual([]);
  expect(takenEmpty).toEqual([]);
});
