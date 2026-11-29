// Q5 (2026-11-27): the practice games and the reading round show a right / wrong answer in the shared AnswerFeedbackBox
// (testID `<mode>-feedback`; the badge and the answer lines are inside it). Mock pattern: practiceModes.test.tsx.

jest.mock('@/lib/speech', () => require('@/test-utils/mocks').speechMock());
jest.mock('expo-router', () => ({
  useFocusEffect: (cb: () => void) => {
    const { useEffect } = require('react');
    useEffect(cb, []);
  },
  router: { push: jest.fn() },
}));
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, left: 0, right: 0, bottom: 0 }),
}));
jest.mock('@/lib/buildFlavor', () => ({ IS_PLAY_BUILD: false, FEEDBACK_URL: 'https://example.test/feedback' }));

import { fireEvent, render, within } from '@testing-library/react-native';
import { StyleSheet } from 'react-native';

import { findPcicItem, pcicItemsForLevel, setPcicTarget } from '@/data/pcic';
import { getDb } from '@/lib/database';
import { GRAMMAR_PROGRESS_KEY } from '@/lib/grammar/syllabus';
import { __resetForTests as resetDailyXp } from '@/lib/dailyXp';
import { setLanguage, t } from '@/lib/i18n';
import { dictationWord } from '@/lib/practice/dictation';
import { loadSavedGame, saveGame } from '@/lib/practice/gameRound';
import { buildQuestion, oppositesOf, type OppositesState } from '@/lib/practice/opposites';
import { savePracticeMode } from '@/lib/practice/practiceMode';
import { parsePracticeRound } from '@/lib/practice/practiceRound';
import { readingWordFor, resolveSet, type ResolvedQuestion } from '@/lib/practice/reading';
import { scrambleTiles, scrambleWord, seedOf, type ScrambleState } from '@/lib/practice/scramble';
import { speak } from '@/lib/speech';
import { sm2NewCard, type Sm2Card } from '@/lib/sm2';
import { ThemeProvider } from '@/lib/ThemeContext';
import { localDateString } from '@/lib/usageStats';
import PracticeScreen from '../practice';
import { makeFlush } from '@/test-utils/flush';

jest.setTimeout(60000);

const mockSpeak = speak as jest.Mock;
const flush = makeFlush(20);
const tapFlush = makeFlush(8);
const answerFlush = makeFlush(12);
const FEEDBACK = () => t().feedback.button;

const learned = (itemId: string, due: string): Sm2Card => ({
  ...sm2NewCard(itemId),
  state: 'review',
  interval: 4,
  reps: 2,
  due,
  lastReview: '2000-01-01',
  introducedAt: '2000-01-01',
});

// The first 100 words of A1 are learned; `dueCount` of them are due (the first ones, the longest overdue first).
const learnWords = async (dueCount = 12) => {
  setPcicTarget('es');
  const items = pcicItemsForLevel('A1').slice(0, 100);
  for (const [i, it] of items.entries()) {
    await getDb().upsertPcicCard(learned(it.id, i < dueCount ? `2000-01-${String(i + 1).padStart(2, '0')}` : '2099-01-01'));
  }
};
// About 40 adjectives, every pair complete (as in practiceOpposites.test.tsx).
const learnAdjectives = async (dueCount = 12, size = 40) => {
  setPcicTarget('es');
  const all = [...pcicItemsForLevel('A1'), ...pcicItemsForLevel('A2'), ...pcicItemsForLevel('B1')];
  const ids = new Set<string>();
  for (const it of all) {
    if (ids.size >= size) break;
    if (it.pos !== 'adj' || oppositesOf(it.id).length === 0) continue;
    ids.add(it.id);
    for (const p of oppositesOf(it.id)) if (findPcicItem(p)?.pos === 'adj') ids.add(p);
  }
  const askable = [...ids].filter((id) => buildQuestion(findPcicItem(id)!, ids) !== null);
  const due = new Map(askable.slice(0, dueCount).map((id, n) => [id, `2000-01-${String(n + 1).padStart(2, '0')}`]));
  for (const id of ids) await getDb().upsertPcicCard(learned(id, due.get(id) ?? '2099-01-01'));
};

const mount = async () => {
  const view = render(<ThemeProvider><PracticeScreen /></ThemeProvider>);
  await flush();
  return view;
};
type View = Awaited<ReturnType<typeof mount>>;

const press = async (view: View, testID: string) => {
  fireEvent.press(view.getByTestId(testID));
  await (testID.startsWith('scramble-letter-') ? tapFlush() : testID.startsWith('opposites-option-') || testID === 'dictation-check' || testID.startsWith('practice-option-') ? answerFlush() : flush());
};
const toneOf = (view: View, id: string) => StyleSheet.flatten(view.getByTestId(id).props.style).borderStyle;

// the box is there, with the badge (and every extra line) inside it
const expectBox = (view: View, box: string, inside: string[]) => {
  const el = view.getByTestId(box);
  for (const id of inside) expect(within(el).getByTestId(id)).toBeTruthy();
};

beforeEach(async () => {
  mockSpeak.mockClear();
  await getDb().resetPcicCards();
  await getDb().setPracticeRound(null);
  await getDb().setStrictAccents(false);
  await saveGame('opposites', null);
  await saveGame('dictation', null);
  await saveGame('scramble', null);
  await savePracticeMode('reading');
});
afterEach(() => setLanguage('en'));

describe('Opposites: the answer box', () => {
  const state = async () => (await loadSavedGame('opposites'))!.state as OppositesState;
  const idx = async (right: boolean) => {
    const st = await state();
    const q = st.questions[st.queue[0]];
    return right ? q.options.indexOf(q.answer) : q.options.findIndex((o) => o !== q.answer);
  };

  it('no box before the answer, a right answer shows the box with the badge, the feedback button is there before and after', async () => {
    await learnAdjectives();
    const view = await mount();
    await press(view, 'practice-mode-opposites');
    expect(view.queryByTestId('opposites-feedback')).toBeNull();
    expect(view.getByLabelText(FEEDBACK())).toBeTruthy();
    await press(view, `opposites-option-${await idx(true)}`);
    expectBox(view, 'opposites-feedback', ['opposites-result']);
    expect(toneOf(view, 'opposites-feedback')).toBe('solid');
    expect(view.getByLabelText(FEEDBACK())).toBeTruthy();
    view.unmount();
  });

  it('a wrong answer shows the dashed box with the badge and the right answer inside', async () => {
    await learnAdjectives();
    const view = await mount();
    await press(view, 'practice-mode-opposites');
    await press(view, `opposites-option-${await idx(false)}`);
    expectBox(view, 'opposites-feedback', ['opposites-result', 'opposites-answer']);
    expect(toneOf(view, 'opposites-feedback')).toBe('dashed');
    view.unmount();
  });

  it('exit and re-entry after 2 answers: the round position and the credited words are kept', async () => {
    await learnAdjectives();
    const first = await mount();
    await press(first, 'practice-mode-opposites');
    await press(first, `opposites-option-${await idx(true)}`);
    await press(first, 'opposites-next');
    await press(first, `opposites-option-${await idx(true)}`);
    await press(first, 'opposites-next');
    const before = await state();
    first.unmount();
    const second = await mount();
    expect(second.getByText('3/8')).toBeTruthy();
    expect(await state()).toEqual(before);
    expect(before.right).toHaveLength(2);
    expect(second.queryByTestId('opposites-feedback')).toBeNull();
    second.unmount();
  });
});

describe('Dictation: the answer box', () => {
  const queue = async () => ((await loadSavedGame('dictation'))!.state as { queue: string[] }).queue;
  const answerWith = async (view: View, right: boolean) => {
    const text = right ? dictationWord(findPcicItem((await queue())[0])!, 'es').say : 'zzzz';
    fireEvent.changeText(view.getByTestId('dictation-input'), text);
    await flush();
    await press(view, 'dictation-check');
  };

  it('no box before the check; a right answer: the box holds the badge, the answer and the meaning; the feedback button stays', async () => {
    await learnWords();
    const view = await mount();
    await press(view, 'practice-mode-dictation');
    expect(view.queryByTestId('dictation-feedback')).toBeNull();
    expect(view.getByLabelText(FEEDBACK())).toBeTruthy();
    await answerWith(view, true);
    expectBox(view, 'dictation-feedback', ['dictation-result', 'dictation-answer', 'dictation-meaning']);
    expect(toneOf(view, 'dictation-feedback')).toBe('solid');
    expect(view.getByLabelText(FEEDBACK())).toBeTruthy();
    view.unmount();
  });

  it('a wrong answer: the dashed box with the badge, the answer and the meaning', async () => {
    await learnWords();
    const view = await mount();
    await press(view, 'practice-mode-dictation');
    await answerWith(view, false);
    expectBox(view, 'dictation-feedback', ['dictation-result', 'dictation-answer', 'dictation-meaning']);
    expect(toneOf(view, 'dictation-feedback')).toBe('dashed');
    view.unmount();
  });
});

describe('Scramble: the answer box', () => {
  const stateOf = async () => (await loadSavedGame('scramble'))!.state as ScrambleState;
  const headWord = async () => {
    const id = (await stateOf()).queue[0];
    const word = scrambleWord(findPcicItem(id)!, 'es');
    return { word, tiles: scrambleTiles(word.letters, seedOf(id)) };
  };
  const tapRight = async (view: View) => {
    const { word, tiles } = await headWord();
    const used = new Set((await stateOf()).used);
    for (let k = used.size; k < word.letters.length; k++) {
      const index = tiles.findIndex((l, i) => l === word.letters[k] && !used.has(i));
      used.add(index);
      await press(view, `scramble-letter-${index}`);
    }
  };
  const tapWrong = async (view: View) => {
    const { word, tiles } = await headWord();
    const used = new Set((await stateOf()).used);
    const next = word.letters[used.size];
    await press(view, `scramble-letter-${tiles.findIndex((l, i) => l !== next && !used.has(i))}`);
  };
  const start = async () => {
    await learnWords();
    const view = await mount();
    await press(view, 'practice-mode-scramble');
    return view;
  };

  it('no box while solving; a clean solve is the solid box with the badge; the feedback button is there before and after', async () => {
    const view = await start();
    expect(view.queryByTestId('scramble-feedback')).toBeNull();
    expect(view.getByLabelText(FEEDBACK())).toBeTruthy();
    await tapRight(view);
    expectBox(view, 'scramble-feedback', ['scramble-result']);
    expect(toneOf(view, 'scramble-feedback')).toBe('solid');
    expect(view.getByLabelText(FEEDBACK())).toBeTruthy();
    view.unmount();
  });

  it('a flawed solve is the dashed box with its sentence inside', async () => {
    const view = await start();
    await tapWrong(view);
    await tapRight(view);
    expectBox(view, 'scramble-feedback', ['scramble-result']);
    expect(toneOf(view, 'scramble-feedback')).toBe('dashed');
    expect(within(view.getByTestId('scramble-feedback')).getByText('1 mistake, no half this time')).toBeTruthy();
    view.unmount();
  });

  it('a skipped solve is the dashed box with the solution sentence inside', async () => {
    const view = await start();
    await press(view, 'scramble-skip');
    expectBox(view, 'scramble-feedback', ['scramble-result']);
    expect(toneOf(view, 'scramble-feedback')).toBe('dashed');
    expect(within(view.getByTestId('scramble-feedback')).getByText('Solution')).toBeTruthy();
    view.unmount();
  });
});

describe('Reading round: the answer box', () => {
  const DUE = ['o19', 'o37', 'o20', 'o38', 'o3'];
  const seeded = (seed: number) => {
    let x = seed;
    return () => {
      x = (x * 1664525 + 1013904223) % 4294967296;
      return x / 4294967296;
    };
  };
  const saved = async () => parsePracticeRound(await getDb().getPracticeRound());
  const questions = async (): Promise<ResolvedQuestion[]> => {
    const round = (await saved())!;
    const words = round.ids.map((id) => readingWordFor(findPcicItem(id)!, 'es')!);
    return resolveSet(words, round.qs, findPcicItem, 'es')!.resolved;
  };
  const optionCount = (q: ResolvedQuestion) => (q.kind === 'meaning' ? q.options.length : 2);
  const answer = async (view: View, n: number, right = true) => {
    const q = (await questions())[n - 1];
    await press(view, `practice-option-${right ? q.correct : (q.correct + 1) % optionCount(q)}`);
  };
  const learnReading = async () => {
    setPcicTarget('es');
    for (const it of pcicItemsForLevel('A1').slice(0, 100)) {
      const at = DUE.indexOf(it.id);
      await getDb().upsertPcicCard(learned(it.id, at === -1 ? '2099-01-01' : `2000-01-0${at + 1}`));
    }
  };

  beforeEach(async () => {
    jest.spyOn(Math, 'random').mockImplementation(seeded(11));
    await getDb().setGameProgress(GRAMMAR_PROGRESS_KEY, 'presente-regular', 'done', { correct: 1, total: 1 });
    resetDailyXp();
    await getDb().addDailyXpTenths(localDateString(), -100000);
  });
  afterEach(() => jest.restoreAllMocks());

  it('no box before the answer; a right answer: the box holds the badge and the explanation; the feedback button stays', async () => {
    await learnReading();
    const view = await mount();
    await press(view, 'practice-action');
    expect(view.queryByTestId('practice-feedback')).toBeNull();
    expect(view.getByLabelText(FEEDBACK())).toBeTruthy();
    await answer(view, 1, true);
    expectBox(view, 'practice-feedback', ['practice-explanation']);
    expect(within(view.getByTestId('practice-feedback')).getByText('Correct')).toBeTruthy();
    expect(toneOf(view, 'practice-feedback')).toBe('solid');
    expect(view.getByLabelText(FEEDBACK())).toBeTruthy();
    view.unmount();
  });

  it('a wrong answer: the dashed box with the badge and the explanation', async () => {
    await learnReading();
    const view = await mount();
    await press(view, 'practice-action');
    await answer(view, 1, false);
    expectBox(view, 'practice-feedback', ['practice-explanation']);
    expect(within(view.getByTestId('practice-feedback')).getByText('Not quite')).toBeTruthy();
    expect(toneOf(view, 'practice-feedback')).toBe('dashed');
    view.unmount();
  });

  it('exit and re-entry after 2 answers: question 3 comes back, the earlier picks are kept', async () => {
    await learnReading();
    const first = await mount();
    await press(first, 'practice-action');
    await answer(first, 1);
    await press(first, 'practice-action');
    await answer(first, 2, false);
    await press(first, 'practice-action');
    const picks = (await saved())!.picks.slice(0, 2);
    first.unmount();
    const second = await mount();
    expect(second.getByText('3/5')).toBeTruthy();
    expect((await saved())!.picks.slice(0, 2)).toEqual(picks);
    expect(second.queryByTestId('practice-feedback')).toBeNull();
    second.unmount();
  });
});
