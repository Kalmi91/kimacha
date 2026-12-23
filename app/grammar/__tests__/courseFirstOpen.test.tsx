// The first opening of the Grammar tab: until the learner's direction is read from the database, no lesson list is drawn. The
// list used to start with the Spanish lessons under English titles, for a learner of English, German or Hungarian too.

jest.mock('expo-router', () => ({
  useRouter: () => ({ back: jest.fn(), push: jest.fn() }),
  usePathname: () => '/grammar',
  useFocusEffect: (cb: () => void) => {
    const { useEffect } = require('react');
    useEffect(cb, []);
  },
}));

import { render, screen } from '@testing-library/react-native';

import { getDb } from '@/lib/database.web';
import { syllabusForLevel } from '@/lib/grammar/syllabus';
import { setLanguage } from '@/lib/i18n';
import type { Level } from '@/data/words';
import GrammarSyllabusScreen from '@/app/(tabs)/course';
import { makeFlush } from '@/test-utils/flush';
import { resetGrammarTabLevel } from '@/test-utils/grammarTab';

const flush = makeFlush(1);
const LEVELS: Level[] = ['A1', 'A2', 'B1', 'B2', 'C1'];

const shownTopics = () => screen.queryAllByTestId(/^grammar-topic-/).map((n) => String(n.props.testID).slice('grammar-topic-'.length));

describe.each([
  ['hu', 'en'],
  ['es', 'en'],
  ['hu', 'de'],
  ['en', 'hu'],
  ['hu', 'es'],
] as const)('first opening of the Grammar tab, %s speaker learning %s', (source, target) => {
  beforeEach(async () => {
    const db = getDb();
    await db.setOnboarding(source, target);
    setLanguage(source);
    (db as any).__setLevelForTest('A1');
    await resetGrammarTabLevel(db);
  });
  afterEach(() => setLanguage('en'));

  it('draws no lesson before the direction is known, and only lessons of the learned language after it', async () => {
    const own = new Map(LEVELS.flatMap((l) => syllabusForLevel(l, target)).map((tp) => [tp.id, tp]));

    render(<GrammarSyllabusScreen />);
    expect(shownTopics()).toEqual([]);
    expect(screen.queryAllByTestId(/^grammar-level-/)).toHaveLength(0);
    expect(screen.queryByTestId('grammar-overall-bar')).toBeNull();

    // every state on the way to the loaded list, one promise turn at a time
    for (let i = 0; i < 12; i += 1) {
      await flush();
      expect(shownTopics().filter((id) => !own.has(id))).toEqual([]);
    }

    const first = syllabusForLevel('A1', target)[0];
    expect(shownTopics()).toEqual(expect.arrayContaining(syllabusForLevel('A1', target).map((tp) => tp.id)));
    expect(screen.getAllByText(first.title[source] ?? first.title.en).length).toBeGreaterThan(0);
  });
});
