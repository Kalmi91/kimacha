// The table deck's word cards (the glossary of a lesson) carry the Hungarian meaning, so a Hungarian speaker is not
// asked in Spanish (en course) or English (es course).

import { lessonFor } from '../syllabus';
import { wordCellsWithHu } from '../tableDeck';

describe('word deck cards carry the Hungarian meaning', () => {
  it('en course: a glossary card has a Hungarian prompt', () => {
    const lesson = lessonFor('en', 'past_simple_regular');
    const cards = wordCellsWithHu(lesson, 'en');
    const stopped = cards.find((c) => c.id === 'glossary::stopped');
    expect(stopped?.hu).toBeTruthy();
    expect(stopped?.hu).not.toBe(stopped?.es);
  });

  it('en course: every card of the deck has a Hungarian prompt', () => {
    const lesson = lessonFor('en', 'past_simple_regular');
    const cards = wordCellsWithHu(lesson, 'en');
    expect(cards.length).toBeGreaterThan(0);
    expect(cards.filter((c) => !c.hu)).toEqual([]);
  });
});
