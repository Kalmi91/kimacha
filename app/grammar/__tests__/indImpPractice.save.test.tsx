// The lesson "Preterite or imperfect?" (indefinido-imperfecto) with its own practice: what a round saves and pays.
// Mock pattern: mistakeResume.play.test.tsx.

jest.mock('expo-speech', () => ({
  speak: jest.fn(),
  stop: jest.fn(),
  getAvailableVoicesAsync: jest.fn(async () => []),
}));
jest.mock('@/lib/speech', () => require('@/test-utils/mocks').speechMock());
jest.mock('@/lib/xpAward', () => ({ ...jest.requireActual('@/lib/xpAward'), awardXpThen: jest.fn() }));
const mockTopicId = 'indefinido-imperfecto';
jest.mock('expo-router', () => ({
  useRouter: () => ({ back: jest.fn(), push: jest.fn(), replace: jest.fn() }),
  usePathname: () => '/grammar',
  useFocusEffect: (cb: () => void) => {
    const { useEffect } = require('react');
    useEffect(cb, []);
  },
  useLocalSearchParams: () => ({ topic: mockTopicId }),
}));

import { fireEvent, render, screen } from '@testing-library/react-native';

import { getDb } from '@/lib/database';
import { saveDrillResume } from '@/lib/drillResume';
import {
  drawRound,
  exerciseOf,
  fromEsAccept,
  practiceFor,
  roundKey,
  xpItemId,
  type ExerciseId,
  type PracticeItem,
} from '@/lib/grammar/lessonPractice';
import { GRAMMAR_PROGRESS_KEY } from '@/lib/grammar/syllabus';
import { setLanguage } from '@/lib/i18n';
import { RESUME_GAME_ID } from '@/lib/resumeRoute';
import { localDateString } from '@/lib/usageStats';
import { awardXpThen } from '@/lib/xpAward';
import { makeFlush } from '@/test-utils/flush';
import GrammarLessonScreen from '../[topic]';

// What the round saves and pays: "I mistyped", the XP per answer, a wrong answer never counted as right, a cloze with one wrong
// gap, leaving on the feedback screen. Helpers as in indImpPractice.play.test.tsx.

const flush = makeFlush(4);
const TOPIC = 'indefinido-imperfecto';
const NOW = 1700000000000;
const SEED = NOW % 2147483647;
const practice = practiceFor('es', TOPIC)!;
const idsOf = (ex: ExerciseId) => exerciseOf(practice, ex).items.map((i) => i.id);
const itemOf = (ex: ExerciseId, id: string) => exerciseOf(practice, ex).items.find((i) => i.id === id) as PracticeItem;
const round = (ex: ExerciseId) => drawRound(ex, idsOf(ex), new Set(), SEED);

const rowOf = async (itemId: string) => (await getDb().getGameProgress(GRAMMAR_PROGRESS_KEY)).find((r) => r.itemId === itemId);
const rightIds = async (ex: ExerciseId): Promise<string[]> => ((await rowOf(`${TOPIC}:practice:${ex}`))?.data as { right: string[] } | undefined)?.right ?? [];
const savedRound = async (ex: ExerciseId) => (await rowOf(roundKey(TOPIC, ex)))?.data as { ids: string[]; n: number; ok: number; bad: string[]; misses: unknown[] } | null | undefined;

async function openLesson() {
  const view = render(<GrammarLessonScreen />);
  await flush();
  return view;
}
async function press(testID: string) {
  fireEvent.press(screen.getByTestId(testID));
  await flush(1);
}
async function type(testID: string, text: string) {
  fireEvent.changeText(screen.getByTestId(testID), text);
  await flush(1);
}
/** Answers the item on the screen (pick, trans or opencloze), right or wrong, up to the feedback, then Next when asked. */
async function answerItem(ex: ExerciseId, item: PracticeItem, ok: boolean, next = true) {
  if (ex === 'pick') {
    const it = item as { tense: 0 | 1 };
    await press(`practice-option-${ok ? it.tense : 1 - it.tense}`);
  } else if (ex === 'trans') {
    const it = item as { dir: string; accept: string[] };
    await type('practice-input', ok ? (it.dir === 'toEs' ? it.accept[0] : fromEsAccept(item as never, 'en')[0]) : 'zzz');
    await press('practice-check');
  } else if (ex === 'opencloze') {
    const it = item as { answers: string[][] };
    for (let i = 0; i < it.answers.length; i++) await type(`practice-gap-${i}`, ok ? it.answers[i][0] : 'zzz');
    await press('practice-check');
  }
  if (next) await press('practice-next');
}
/** The app is closed and opened again: the exercise's save is what is left. */
async function restart(view: { unmount: () => void }, ex: ExerciseId) {
  await saveDrillResume(getDb(), { topicId: TOPIC, kind: ex, day: localDateString() });
  view.unmount();
  await flush();
  await saveDrillResume(getDb(), { topicId: TOPIC, kind: ex, day: localDateString() });
  return openLesson();
}

describe('lesson "Preterite or imperfect?": what a round saves and pays', () => {
  beforeEach(async () => {
    jest.spyOn(Date, 'now').mockReturnValue(NOW);
    await getDb().setOnboarding('en', 'es');
    (getDb() as any).__setLevelForTest('A1');
    setLanguage('en');
    await getDb().resetGameProgress(GRAMMAR_PROGRESS_KEY);
    await getDb().resetGameProgress(RESUME_GAME_ID);
    (awardXpThen as jest.Mock).mockClear();
  });
  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('"I mistyped" after a wrong typed answer counts as right at the first try: no AGAIN, no mistake, the id saved, kept after a restart', async () => {
    let view = await openLesson();
    await press('grammar-start-trans');
    const m = round('trans');
    const first = m.ids[0];
    await answerItem('trans', itemOf('trans', first), false, false);
    await press('grammar-mistyped');
    expect(await rightIds('trans')).toEqual([first]);
    expect(await savedRound('trans')).toMatchObject({ n: 1, ok: 1, bad: [], misses: [] });
    expect((await savedRound('trans'))!.ids).toHaveLength(10);
    view = await restart(view, 'trans');
    expect(screen.getByTestId('grammar-drill-progress')).toHaveTextContent(/^2 \/ 10/);
    expect(screen.queryByTestId('practice-again')).toBeNull();
    expect(await rightIds('trans')).toEqual([first]);
    // the rest of the round right: a perfect score and no list of mistakes
    for (const id of m.ids.slice(1)) await answerItem('trans', itemOf('trans', id), true);
    expect(screen.getByTestId('grammar-score')).toHaveTextContent('10/10');
    expect(screen.queryAllByTestId('grammar-mistake')).toHaveLength(0);
    view.unmount();
  });

  it('pays the XP once per right answer, nothing for a wrong one, and once after "I mistyped"', async () => {
    const view = await openLesson();
    await press('grammar-start-pick');
    const m = round('pick');
    await answerItem('pick', itemOf('pick', m.ids[0]), true);
    expect(awardXpThen).toHaveBeenCalledTimes(1);
    expect((awardXpThen as jest.Mock).mock.calls[0].slice(0, 2)).toEqual(['grammar', xpItemId(TOPIC, 'pick', m.ids[0])]);
    await answerItem('pick', itemOf('pick', m.ids[1]), false);
    expect(awardXpThen).toHaveBeenCalledTimes(1);
    await press('grammar-back');
    await press('grammar-start-trans');
    (awardXpThen as jest.Mock).mockClear();
    const t = round('trans');
    await answerItem('trans', itemOf('trans', t.ids[0]), false, false);
    expect(awardXpThen).toHaveBeenCalledTimes(0);
    await press('grammar-mistyped');
    expect(awardXpThen).toHaveBeenCalledTimes(1);
    expect((awardXpThen as jest.Mock).mock.calls[0].slice(0, 2)).toEqual(['grammar', xpItemId(TOPIC, 'trans', t.ids[0])]);
    view.unmount();
  });

  it('a wrong answer never puts its id into the right row', async () => {
    const view = await openLesson();
    await press('grammar-start-pick');
    const m = round('pick');
    await answerItem('pick', itemOf('pick', m.ids[0]), false);
    expect(await rightIds('pick')).toEqual([]);
    await answerItem('pick', itemOf('pick', m.ids[1]), true);
    expect(await rightIds('pick')).toEqual([m.ids[1]]);
    view.unmount();
  });

  it('a gap text with the first gap right and another wrong is wrong', async () => {
    const view = await openLesson();
    await press('grammar-start-opencloze');
    const m = round('opencloze');
    const item = itemOf('opencloze', m.ids[0]) as unknown as { answers: string[][] };
    expect(item.answers.length).toBeGreaterThan(1);
    await type('practice-gap-0', item.answers[0][0]);
    for (let i = 1; i < item.answers.length; i++) await type(`practice-gap-${i}`, 'zzz');
    await press('practice-check');
    expect(await rightIds('opencloze')).toEqual([]);
    expect((await savedRound('opencloze'))!.bad).toEqual([m.ids[0]]);
    view.unmount();
  });

  it.each([true, false])('leaving on the feedback screen before Next (answer right: %s) and restarting loses nothing and counts nothing twice', async (ok) => {
    let view = await openLesson();
    await press('grammar-start-pick');
    const m = round('pick');
    await answerItem('pick', itemOf('pick', m.ids[0]), ok, false);
    await press('grammar-back');
    expect(await rightIds('pick')).toEqual(ok ? [m.ids[0]] : []);
    view = await restart(view, 'pick');
    expect(screen.getByTestId('grammar-drill-progress')).toHaveTextContent(ok ? /^2 \/ 10/ : /^1 \/ 10/);
    // play the saved queue to its end, every item right
    let guard = 0;
    while (screen.queryByTestId('grammar-score') === null && guard++ < 20) {
      const saved = (await savedRound('pick'))!;
      await answerItem('pick', itemOf('pick', saved.ids[saved.n]), true);
    }
    expect(screen.getByTestId('grammar-score')).toHaveTextContent(ok ? '10/10' : '9/10');
    expect(screen.queryAllByTestId('grammar-mistake')).toHaveLength(ok ? 0 : 1);
    expect(new Set(await rightIds('pick')).size).toBe(ok ? 10 : 9);
    expect((await rightIds('pick')).length).toBe(ok ? 10 : 9);
    view.unmount();
  });
});
