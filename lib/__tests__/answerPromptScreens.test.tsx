// Rows 835-837 and 661: every screen with a typed answer asks its word the way the Learn card does, in every language
// pair (also when English is learned): the prompt centred with its 🔊 (PromptWord), the part-of-speech chip (PosChip)
// and the article buttons (ArticleRow), all from components/learn/AnswerPrompt.tsx. A typed screen that asks no word
// card is listed in answerPromptScreens.baseline.json with the reason; the list only shrinks.
jest.mock('@/lib/speech', () => require('@/test-utils/mocks').speechMock());
jest.mock('@/lib/screenFeedback', () => ({ __esModule: true, default: () => null }));
jest.mock('@/components/learn/MistakesEntry', () => ({ __esModule: true, default: () => null }));
jest.mock('@/components/LevelPickerSheet', () => ({ __esModule: true, default: () => null }));
jest.mock('expo-router', () => ({
  useRouter: () => ({ push: jest.fn(), back: jest.fn() }),
  router: { push: jest.fn() },
}));

import fs from 'fs';
import path from 'path';
import { fireEvent, render, waitFor, within } from '@testing-library/react-native';
import { StyleSheet } from 'react-native';

import PcicCardView, { type PcicCardViewProps } from '@/components/learn/PcicCardView';
import { PCIC_LEVELS, pcicItemsForLevel, setPcicTarget, type PcicItem, type PcicTarget } from '@/data/pcic';
import { articleOf, bodyOf } from '@/lib/articlePicker';
import { getDb } from '@/lib/database';
import { setLanguage, t } from '@/lib/i18n';
import { MISSED_GAME_ID, resetMissedSeedCache } from '@/lib/missedWords';
import { wordIn } from '@/lib/pcicItemText';
import { posOf, type PosInfo } from '@/lib/pcicPos';
import type { Sm2Card } from '@/lib/sm2';
import { ThemeProvider } from '@/lib/ThemeContext';
import MissedWordsScreen from '@/app/missed-words';

jest.setTimeout(30000);

// ---- every typed-answer screen (static scan) ----

const ROOT = path.resolve(__dirname, '..', '..');
const OWNERS = ['components/learn/AnswerInput.tsx', 'components/learn/AnswerPrompt.tsx'];
const WORD_SCREENS = ['app/missed-words.tsx', 'components/learn/PcicCardView.tsx'];

function stripComments(src: string): string {
  return src.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:'"`\\])\/\/.*$/gm, '$1');
}

const USES_ANSWER_INPUT = /import\s[^;]*?\b(?:AnswerInput|useAnswerInput)\b[^;]*?from\s*['"][^'"]*\/AnswerInput['"]/;
const IMPORTS_PROMPT = /import\s[^;]*?from\s*['"][^'"]*\/AnswerPrompt['"]/;
const usesSharedPrompt = (src: string) =>
  IMPORTS_PROMPT.test(src) && ['<PromptWord\\b', '<PosChip\\b', '<ArticleRow\\b'].every((tag) => new RegExp(tag).test(src));

function walk(dir: string): string[] {
  const out: string[] = [];
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) {
      if (e.name === '__tests__' || e.name === 'node_modules') continue;
      out.push(...walk(p));
    } else if (/\.tsx?$/.test(e.name) && !/\.test\.tsx?$/.test(e.name)) out.push(p);
  }
  return out;
}

const scoped = ['app', 'components', 'lib']
  .flatMap((d) => walk(path.join(ROOT, d)))
  .map((f) => ({ rel: path.relative(ROOT, f).split(path.sep).join('/'), src: stripComments(fs.readFileSync(f, 'utf8')) }))
  .filter((f) => !OWNERS.includes(f.rel) && USES_ANSWER_INPUT.test(f.src))
  .sort((a, b) => (a.rel < b.rel ? -1 : 1));

const baseline: Record<string, string> = JSON.parse(
  fs.readFileSync(path.join(__dirname, 'answerPromptScreens.baseline.json'), 'utf8')
);

describe('every typed-answer screen asks its word with the shared prompt', () => {
  it('the scan is not silently empty', () => {
    expect(scoped.length).toBeGreaterThanOrEqual(20);
  });

  it('a typed screen uses PromptWord, PosChip and ArticleRow, or the baseline says why it asks no word card', () => {
    const bad = scoped
      .filter((f) => !usesSharedPrompt(f.src) && !baseline[f.rel])
      .map((f) => `${f.rel}: render PromptWord, PosChip and ArticleRow from components/learn/AnswerPrompt, or add a baseline entry with the reason`);
    expect(bad).toEqual([]);
  });

  it('no stale baseline entry (the list only shrinks)', () => {
    const stale = Object.keys(baseline).filter((rel) => {
      const f = scoped.find((s) => s.rel === rel);
      return !f || usesSharedPrompt(f.src);
    });
    expect(stale).toEqual([]);
  });

  it('baseline entries are well formed and sorted, and the word screens are not in it', () => {
    const keys = Object.keys(baseline);
    expect(keys).toEqual([...keys].sort());
    for (const reason of Object.values(baseline)) expect(reason.trim().length).toBeGreaterThan(15);
    for (const rel of WORD_SCREENS) {
      expect(baseline[rel]).toBeUndefined();
      expect(scoped.find((s) => s.rel === rel)).toBeDefined();
    }
  });
});

// ---- the Learn card and Practice missed words, the same in every pair ----

const plain = (s?: string) => !!s && !/[/(]/.test(s);

// A noun with its article when Spanish is learned (836), a verb from the card's own word class when English is (661).
function wordFor(source: PcicTarget, target: PcicTarget): { item: PcicItem; pos: PosInfo } {
  setPcicTarget(target, source);
  for (const level of PCIC_LEVELS) {
    const item = pcicItemsForLevel(level).find((i) =>
      i.kind === 'word' && plain(wordIn(i, source)) && plain(wordIn(i, target)) &&
      (target === 'es' ? posOf(i)?.pos === 'noun' && articleOf(i.es, 'es') !== '' : i.pos === 'verb'));
    if (item) return { item, pos: target === 'es' ? posOf(item)! : { pos: item.pos! } };
  }
  throw new Error(`no test word for ${source}→${target}`);
}

const noop = () => {};
const asyncNoop = async () => {};
function learnProps(source: PcicTarget, target: PcicTarget, item: PcicItem): PcicCardViewProps {
  const current: Sm2Card = { itemId: item.id, state: 'new', step: 0, ease: 2.5, interval: 0, reps: 0, lapses: 0, due: '', lastReview: null, introducedAt: null };
  return {
    loading: false, level: 'A1', newOrder: [], dueRemaining: 0, newRemaining: 1, doneToday: 0, xpToday: 0,
    target, sourceLang: source, dockLift: 0, kbHeight: 0, dockH: 0, languagePair: `${source}→${target}`,
    current, currentItem: item,
    allLevelCards: [], allCards: new Map([[current.itemId, current]]), queue: [current], today: '2026-12-09',
    batchBase: { day: '', level: '', n: 0 }, answerText: wordIn(item, target), promptSource: wordIn(item, source),
    grade: null, articlePick: '', typedAnswer: '', cardSeq: 0, inputRef: { current: null },
    setLevelSheetOpen: noop, lastGraded: null, handleUndo: asyncNoop,
    introducedTodayByKind: { words: 0, sentences: 0 }, todayNewBudget: 0,
    askMoreNew: false, handleAskMoreNew: noop, handleDeclineMoreNew: noop, levelSheetOpen: false,
    openPlacement: noop, openLevelSettings: noop, handleSelectLevel: asyncNoop, strictAccents: false,
    setDockH: noop, sessionAnswered: 0, sessionNew: 0, sessionAgain: 0, handleMoreNew: noop,
    noteOpenFor: null, setNoteOpenFor: noop, setArticlePick: noop, setTypedAnswer: noop,
    handleCheck: asyncNoop, handleGrade: asyncNoop, handleDontLearn: asyncNoop,
    tired: false, showTired: false, handleTired: asyncNoop, parkedCards: [], progressQueue: [current],
    fatigueOffer: null, handleFatigueOfferAccept: asyncNoop, handleFatigueOfferDecline: asyncNoop,
  };
}

async function openMissed(source: PcicTarget, target: PcicTarget, item: PcicItem) {
  const db = getDb();
  await db.setOnboarding(source, target);
  await db.resetGameProgress(MISSED_GAME_ID);
  await db.setGameProgress(MISSED_GAME_ID, '__seeded', 'done');
  await db.setGameProgress(MISSED_GAME_ID, item.id, 'active', { misses: 2, streak: 0 });
  resetMissedSeedCache();
  const view = render(<ThemeProvider><MissedWordsScreen /></ThemeProvider>);
  await view.findByTestId('missed-words-card');
  return view;
}

type View = ReturnType<typeof render>;
function expectLearnQuestion(view: View, prompt: string, pos: PosInfo, articles: boolean) {
  const row = view.getByTestId('answer-prompt');
  expect(StyleSheet.flatten(row.props.style)).toMatchObject({ flexDirection: 'row', justifyContent: 'center' });
  expect(StyleSheet.flatten(within(row).getByText(prompt).props.style)).toMatchObject({ textAlign: 'center' });
  expect(view.getByTestId('learn-pos')).toHaveTextContent(t().pos[pos.pos], { exact: false });
  if (articles) for (const a of ['el', 'la', 'los', 'las', '⊘']) expect(view.getByText(a)).toBeTruthy();
  return StyleSheet.flatten(row.props.style);
}

const PAIRS: [PcicTarget, PcicTarget][] = [['en', 'es'], ['es', 'en'], ['hu', 'en']];

describe('the Learn card and Practice missed words ask the word the same way', () => {
  beforeEach(() => setLanguage('en'));

  it.each(PAIRS)('%s→%s: centred prompt, word class and article row on both screens', async (source, target) => {
    const { item, pos } = wordFor(source, target);
    const prompt = wordIn(item, source)!;
    const learn = render(<ThemeProvider><PcicCardView {...learnProps(source, target, item)} /></ThemeProvider>);
    const learnRow = expectLearnQuestion(learn, prompt, pos, target === 'es');
    learn.unmount();
    const missed = await openMissed(source, target, item);
    const missedRow = expectLearnQuestion(missed, prompt, pos, target === 'es');
    expect(missedRow).toEqual(learnRow);
  });

  it('missed words grade the picked article with the typed word, like the Learn card (836)', async () => {
    const { item } = wordFor('en', 'es');
    const view = await openMissed('en', 'es', item);
    fireEvent.changeText(view.getByTestId('missed-words-input'), bodyOf(item.es, 'es'));
    fireEvent.press(view.getByText(articleOf(item.es, 'es')));
    fireEvent.press(view.getByTestId('missed-words-check'));
    await waitFor(() => expect(view.getByTestId('missed-words-result')).toBeTruthy());
    expect(within(view.getByTestId('missed-words-result')).getByText(t().games.correctFeedback)).toBeTruthy();
  });
});
