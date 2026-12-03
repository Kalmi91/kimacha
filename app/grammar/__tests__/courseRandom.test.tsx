// The test-% badge on the Grammar tab's lesson rows (🎯), in both the neo-brutalist and the classic list.
// The random round entry card and the level test button left the tab on 2026-12-03 (Kálmán: "Igen, mind a 7").
// Mock pattern: courseBrutal.test.tsx.

jest.mock('expo-speech', () => ({
  speak: jest.fn(),
  stop: jest.fn(),
  getAvailableVoicesAsync: jest.fn(async () => []),
}));
const mockPush = jest.fn();
jest.mock('expo-router', () => ({
  useRouter: () => ({ back: jest.fn(), push: mockPush }),
  usePathname: () => '/grammar',
  useFocusEffect: (cb: () => void) => {
    const { useEffect } = require('react');
    useEffect(cb, []);
  },
}));

import { render, screen } from '@testing-library/react-native';

import { getDb } from '@/lib/database.web';
import { GRAMMAR_PROGRESS_KEY } from '@/lib/grammar/syllabus';
import { GRAMMAR_RANDOM_KEY, type EvidenceAnswer } from '@/lib/grammar/randomRound';
import GrammarSyllabusScreen from '@/app/(tabs)/course';
import { ThemeProvider } from '@/lib/ThemeContext';
import { makeFlush } from '@/test-utils/flush';

const flush = makeFlush(4);

const answers = (ok: number, total: number, kinds: ('choice' | 'form')[] = ['choice']): { answers: EvidenceAnswer[] } => ({
  answers: Array.from({ length: total }, (_, i) => ({
    id: `q${i}`,
    kind: kinds[i % kinds.length],
    ok: i < ok,
    at: '2026-11-01',
  })),
});

describe.each([
  ['neo-brutalist', 'brand'],
  ['classic', 'classic'],
] as const)('grammar tab, random round entry (%s list)', (_name, palette) => {
  beforeEach(async () => {
    mockPush.mockClear();
    const db = getDb();
    await db.setOnboarding('en', 'es');
    (db as any).__setLevelForTest('A1');
    await db.setGrammarPalette(palette);
    await db.resetGameProgress(GRAMMAR_RANDOM_KEY);
    await db.resetGameProgress(GRAMMAR_PROGRESS_KEY);
  });
  afterAll(async () => {
    await getDb().resetGameProgress(GRAMMAR_RANDOM_KEY);
    await getDb().resetGameProgress(GRAMMAR_PROGRESS_KEY);
  });

  it('the badge takes the larger test %, 🎯 behind it; a lesson % that is larger stays plain', async () => {
    const db = getDb();
    await db.setGameProgress(GRAMMAR_RANDOM_KEY, 'presente-regular', 'evidence', answers(3, 4)); // 75%, 4 answers: no tick
    await db.setGameProgress(GRAMMAR_PROGRESS_KEY, 'presente-irregular', 'done', { correct: 10, total: 10 });
    await db.setGameProgress(GRAMMAR_RANDOM_KEY, 'presente-irregular', 'evidence', answers(2, 4)); // 50% < 100%
    const view = render(<ThemeProvider><GrammarSyllabusScreen /></ThemeProvider>);
    await flush();
    const regular = screen.getByTestId('grammar-percent-presente-regular').props.children;
    expect(String(Array.isArray(regular) ? regular.join('') : regular)).toMatch(/^75% 🎯/);
    const irregular = screen.getByTestId('grammar-percent-presente-irregular').props.children;
    expect(String(Array.isArray(irregular) ? irregular.join('') : irregular)).toBe('✓ 100%');
    view.unmount();
  });

  it('a ticked, not finished lesson reads "✓ NN% 🎯"', async () => {
    await getDb().setGameProgress(GRAMMAR_RANDOM_KEY, 'presente-regular', 'evidence', answers(4, 5, ['choice', 'form'])); // 80%, 2 kinds
    const view = render(<ThemeProvider><GrammarSyllabusScreen /></ThemeProvider>);
    await flush();
    const badge = screen.getByTestId('grammar-percent-presente-regular').props.children;
    expect(String(Array.isArray(badge) ? badge.join('') : badge)).toBe('✓ 80% 🎯');
    view.unmount();
  });
});
