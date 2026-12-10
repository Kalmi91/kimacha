// Every glossary card of every grammar topic that has a Hungarian sidecar carries a Hungarian prompt (rows 833, 834:
// a Hungarian speaker was asked in English / Spanish). Complements huWordDeck.test.ts, which covers past_simple_regular.

import { getGrammarTopic } from '@/lib/games/content';
import { EN_GRAMMAR_HU } from '@/lib/games/content/en.hu.index';
import { ES_GRAMMAR_HU } from '@/lib/games/content/es.hu.index';
import { wordCellsWithHu } from '../tableDeck';

describe.each([
  ['en', EN_GRAMMAR_HU],
  ['es', ES_GRAMMAR_HU],
] as const)('word deck, every topic with a Hungarian sidecar (%s course)', (lang, sidecars) => {
  it('every glossary card has a Hungarian prompt', () => {
    const missing: string[] = [];
    for (const topic of Object.keys(sidecars)) {
      const lesson = getGrammarTopic(lang, topic);
      for (const card of wordCellsWithHu(lesson, lang)) {
        if (card.id.startsWith('glossary::') && !card.hu) missing.push(`${topic}:${card.id}`);
      }
    }
    expect(missing).toEqual([]);
  });
});
