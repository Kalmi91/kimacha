// The Hungarian A1 is shown in two parts, A1 and A1+ (lib/pcicBands.ts, data/words/hu/a1-easy.json).

import easyIds from '@/data/words/hu/a1-easy.json';
import { pcicItemsForLevel, setPcicTarget, levelOfItem, type PcicLevel } from '@/data/pcic';
import storiesHu from '@/data/practice/stories-hu.json';
import { knownTokens, unknownTokensIn } from '@/lib/knownSentence';
import { activeBand, bandOrder, levelName, splitBands } from '@/lib/pcicBands';
import { sm2NewCard } from '@/lib/sm2';

const LEVELS: PcicLevel[] = ['A1', 'A2', 'B1', 'B2', 'C1'];
const ids = (level: PcicLevel) => pcicItemsForLevel(level).map((i) => i.id);
const introduced = (list: string[]) => list.map((id) => ({ ...sm2NewCard(id), state: 'review' as const }));

afterEach(() => setPcicTarget('es'));

describe('the two parts of the Hungarian A1', () => {
  it('splits the Hungarian A1 only, every card is in exactly one part and stays on level A1', () => {
    for (const target of ['es', 'en', 'de', 'hu'] as const) {
      setPcicTarget(target);
      for (const level of LEVELS) {
        const bands = splitBands(ids(level));
        if (target !== 'hu' || level !== 'A1') { expect(bands).toBeNull(); continue; }
        expect(bands!.easy.length + bands!.plus.length).toBe(ids(level).length);
        for (const id of [...bands!.easy, ...bands!.plus]) expect(levelOfItem(id)).toBe('A1');
      }
    }
  });

  it('every listed easy id is a card, once', () => {
    setPcicTarget('hu');
    expect(new Set(easyIds).size).toBe(easyIds.length);
    expect(splitBands(ids('A1'))!.easy).toEqual(easyIds.map((id) => `h${id}`));
  });

  it('the easy part has the really basic words and the base verbs, the conjugated and suffixed forms are A1+', () => {
    setPcicTarget('hu');
    const { easy, plus } = splitBands(ids('A1'))!;
    const text = (list: string[]) => new Set(pcicItemsForLevel('A1').filter((i) => list.includes(i.id)).map((i) => i.hu));
    const easyText = text(easy);
    const plusText = text(plus);
    for (const word of ['az anya', 'az apa', 'az alma', 'a fa', 'megy / menni', 'a könyv', 'hét', 'fizet / fizetni']) expect(easyText.has(word)).toBe(true);
    for (const word of ['megyek / én megyek', 'mentem / én mentem', 'a házban', 'kenyeret', 'a házam', 'a házak', 'a nagy cég', 'a fúrógép']) expect(plusText.has(word)).toBe(true);
  });

  it('the example sentence of an easy card uses easy words only, and at least eight A1 stories can be read with them', () => {
    setPcicTarget('hu');
    const { easy } = splitBands(ids('A1'))!;
    const cards = pcicItemsForLevel('A1').filter((i) => easy.includes(i.id));
    const known = knownTokens('hu', { learned: cards.map((c) => ({ text: c.hu!, pos: c.pos })) });
    expect(cards.filter((c) => unknownTokensIn(c.exampleHu ?? '', 'hu', known).length > 0).map((c) => `${c.id} ${c.exampleHu}`)).toEqual([]);
    const readable = storiesHu.filter((s) => s.level === 'A1' && s.sentences.every((x) => easy.includes(x.word) && unknownTokensIn(x.hu, 'hu', known).length === 0));
    expect(readable.length).toBeGreaterThanOrEqual(8);
  });

  it('new words come from the chosen part first and go on into the other one', () => {
    setPcicTarget('hu');
    const all = ids('A1');
    const { easy, plus } = splitBands(all)!;
    expect(bandOrder(all, 'easy')).toEqual([...easy, ...plus]);
    expect(bandOrder(all, 'plus')).toEqual([...plus, ...easy]);
    expect(bandOrder(['x1', 'x2'], null)).toEqual(['x1', 'x2']);
  });

  it('the learner is on A1 until every easy word is introduced, or until A1+ is chosen', () => {
    setPcicTarget('hu');
    const all = ids('A1');
    const { easy } = splitBands(all)!;
    expect(activeBand(all, 'easy', [])).toBe('easy');
    expect(activeBand(all, 'easy', introduced(easy.slice(1)))).toBe('easy');
    expect(activeBand(all, 'easy', introduced(easy))).toBe('plus');
    expect(activeBand(all, 'plus', [])).toBe('plus');
    expect(activeBand(ids('A2'), null, [])).toBeNull();
    expect([levelName('A1', 'easy'), levelName('A1', 'plus'), levelName('B1', null)]).toEqual(['A1', 'A1+', 'B1']);
  });
});
