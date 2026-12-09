// A Hungarian speaker must never see Spanish (or a half-English board) in a match task: every pair of every match item
// of the English and Spanish courses, and every pair that matchDistractors can draw as an extra, has a Hungarian text in
// the lesson's grammar-hu sidecar, and the Hungarian texts of one board are unique (the board stays solvable).
import { getGrammarTopics, isMatchItem } from '@/lib/games/content';
import { huPairMap } from '@/lib/grammar/huPairs';
import { pickMatchDistractors } from '@/lib/grammar/matchDistractors';
import type { MatchItem } from '@/lib/grammar/lessonTypes';

const norm = (s: string) => s.trim().toLowerCase();

describe.each(['en', 'es'])('Hungarian match texts, %s course', (course) => {
  const lessons = getGrammarTopics(course);

  it('has match items to check', () => {
    expect(lessons.flatMap((l) => l.items.filter(isMatchItem)).length).toBeGreaterThan(50);
  });

  it('every pair and every possible extra has a Hungarian text', () => {
    const missing: string[] = [];
    for (const lesson of lessons) {
      const map = huPairMap(course, lesson.topic);
      for (const it of lesson.items) {
        if (!isMatchItem(it)) continue;
        // pairs of this item, plus the pairs of the lesson's other match items (the extra's source pool)
        for (const p of it.pairs) if (!map?.[p.en]) missing.push(`${lesson.topic} | ${it.id} | ${p.en}`);
      }
    }
    expect(missing).toEqual([]);
  });

  it('the Hungarian texts of one board are unique, and an extra never repeats a board text', () => {
    const bad: string[] = [];
    for (const lesson of lessons) {
      const map = huPairMap(course, lesson.topic);
      if (!map) continue;
      for (const it of lesson.items) {
        if (!isMatchItem(it)) continue;
        const item: MatchItem = it;
        const texts = item.pairs.map((p) => norm(map[p.en] ?? ''));
        if (new Set(texts).size !== texts.length) bad.push(`${lesson.topic} | ${item.id} | duplicate Hungarian text`);
        const extra = pickMatchDistractors(item, lesson, 'hu', (p) => map[p.en] ?? '', (p) => (course === 'en' ? p.en : p.es));
        if (extra && texts.includes(norm(extra.left))) bad.push(`${lesson.topic} | ${item.id} | extra repeats a board text`);
      }
    }
    expect(bad).toEqual([]);
  });
});
