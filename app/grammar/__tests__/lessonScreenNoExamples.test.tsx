// 2026-12-14: the lesson screen has no worked-examples block and no "Words in the exercises" list, in EVERY lesson of
// ALL 4 courses (es, en, hu, de). The words of a task are tapped in the task itself instead (LessonGloss).
import * as fs from 'fs';
import * as path from 'path';

jest.mock('expo-speech', () => ({
  speak: jest.fn(),
  stop: jest.fn(),
  getAvailableVoicesAsync: jest.fn(async () => []),
}));
jest.mock('@/lib/speech', () => require('@/test-utils/mocks').speechMock());
// which word is tappable is checked on every lesson by glossLevelData / huGlossLevelData; looking it up here was most of the run
jest.mock('@/lib/grammar/glossLevel', () => ({ ...jest.requireActual('@/lib/grammar/glossLevel'), buildLevelGlossMap: () => new Map() }));

let mockTopicId = 'imperfecto';
jest.mock('expo-router', () => ({
  useRouter: () => ({ back: jest.fn(), push: jest.fn(), replace: jest.fn() }),
  usePathname: () => '/grammar',
  useFocusEffect: (cb: () => void) => {
    const { useEffect } = require('react');
    useEffect(cb, []);
  },
  useLocalSearchParams: () => ({ topic: mockTopicId }),
}));

import { render, screen } from '@testing-library/react-native';

import { getDb } from '@/lib/database.web';
import { lessonFor } from '@/lib/grammar/syllabus';
import GrammarLessonScreen from '../[topic]';
import { makeFlush } from '@/test-utils/flush';

jest.setTimeout(300_000);
const flush = makeFlush(2);

// [source (explanation) language, learned language]
const COURSES: [string, string][] = [['en', 'es'], ['es', 'en'], ['en', 'hu'], ['en', 'de']];
const GRAMMAR_DIR = path.join(__dirname, '..', '..', '..', 'data', 'games', 'grammar');

// the English lesson ids are the file names with underscores (lib/games/content/en.index.ts)
const idsOf = (lang: string): string[] =>
  fs.readdirSync(path.join(GRAMMAR_DIR, lang)).filter((f) => f.endsWith('.json')).map((f) => { const id = f.replace(/\.json$/, ''); return lang === 'en' ? id.replace(/-/g, '_') : id; });

describe('grammar lesson screen: no worked examples, no exercise-word list', () => {
  it.each(COURSES)('every lesson of the course %s -> %s', async (source, learned) => {
    const db = getDb();
    await db.setOnboarding(source, learned);
    (db as any).__setLevelForTest('A1');
    const all = idsOf(learned);
    const ids = all.filter((id) => lessonFor(learned, id));
    // every lesson file resolves to a lesson, so the loop below really covers the whole course
    expect(all.filter((id) => !ids.includes(id))).toEqual([]);
    expect(ids.length).toBeGreaterThan(30);
    const offenders: string[] = [];
    for (const id of ids) {
      mockTopicId = id;
      const view = render(<GrammarLessonScreen />);
      await flush();
      const shown = !!screen.queryByTestId('grammar-back') || !!screen.queryByTestId('speakToggle');
      if (!shown) offenders.push(`${id}: lesson screen not rendered`);
      for (const tid of ['grammar-worked-examples-label', 'grammar-worked-example', 'grammar-exercise-words-toggle', 'grammar-exercise-words', 'grammar-exercise-words-group']) {
        if (screen.queryAllByTestId(tid).length > 0) offenders.push(`${id}: ${tid}`);
      }
      view.unmount();
    }
    expect(offenders).toEqual([]);
  });
});
