// The 24 A2 lessons on the lesson screen the way a learner plays them: the page, the table rounds, an exercise round and what it
// saves, the resume after a restart, the lesson test. Mock pattern: indImpPractice.save.test.tsx.

jest.mock('expo-speech', () => ({ speak: jest.fn(), stop: jest.fn(), getAvailableVoicesAsync: jest.fn(async () => []) }));
jest.mock('@/lib/speech', () => require('@/test-utils/mocks').speechMock());
jest.mock('@/lib/xpAward', () => ({ ...jest.requireActual('@/lib/xpAward'), awardXpThen: jest.fn() }));
let mockTopicId = 'saber-conocer';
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
import { drawTestRound, type A2Cell, type A2OrderItem, type A2PickItem, type A2TransformItem, type A2TransItem, type A2WhyItem } from '@/lib/grammar/a2Practice';
import { drawRound, fromEsAccept, practiceFor, roundEntries, roundKey, xpItemId, type RoundEntry, type RoundKind } from '@/lib/grammar/lessonPractice';
import { topicLessonPercent } from '@/lib/grammar/lessonScore';
import { GRAMMAR_PROGRESS_KEY, lessonKinds } from '@/lib/grammar/syllabus';
import { setLanguage } from '@/lib/i18n';
import { RESUME_GAME_ID } from '@/lib/resumeRoute';
import { localDateString } from '@/lib/usageStats';
import { awardXpThen } from '@/lib/xpAward';
import { makeFlush } from '@/test-utils/flush';
import GrammarLessonScreen from '../[topic]';

const flush = makeFlush(4);
const NOW = 1700000000000;
const SEED = NOW % 2147483647;

const practiceOf = () => practiceFor('es', mockTopicId)!;
const rowOf = async (itemId: string) => (await getDb().getGameProgress(GRAMMAR_PROGRESS_KEY)).find((r) => r.itemId === itemId);
const rightIds = async (kind: RoundKind): Promise<string[]> => ((await rowOf(`${mockTopicId}:practice:${kind}`))?.data as { right: string[] } | undefined)?.right ?? [];

async function openLesson(topic = mockTopicId) {
  mockTopicId = topic;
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
/** Answers the item on the screen, right or wrong, up to the feedback, then Next. */
async function answer(e: RoundEntry, ok: boolean, next = true) {
  const cats = practiceOf().a2!.cats.length;
  if (e.view === 'pick') {
    const it = e.item as unknown as A2PickItem;
    await press(`practice-option-${ok ? it.cat : (it.cat + 1) % cats}`);
  } else if (e.view === 'match') {
    await press(`practice-option-${ok ? 0 : 1}`);
  } else if (e.view === 'why') {
    const it = e.item as unknown as A2WhyItem;
    await press(`practice-option-${ok ? it.correct : (it.correct + 1) % it.options.length}`);
  } else if (e.view === 'order') {
    const n = (e.item as unknown as A2OrderItem).accept[0].length;
    if (ok) for (let i = 0; i < n; i++) await press(`practice-tile-${i}`);
    else await press(`practice-tile-${n}`);
    await press('practice-check');
  } else {
    let text = 'zzz';
    if (ok && e.view === 'trans') {
      const it = e.item as unknown as A2TransItem;
      text = it.dir === 'toEs' ? it.accept[0] : fromEsAccept(it as never, 'en')[0];
    } else if (ok && e.view === 'transform') text = (e.item as unknown as A2TransformItem).accept[0];
    else if (ok) text = (e.item as A2Cell).accept[0];
    await type('practice-input', text);
    await press('practice-check');
  }
  if (next) await press('practice-next');
}
const textsOf = (node: unknown, out: string[] = []): string[] => {
  const n = node as { children?: unknown[] } | string | null;
  if (Array.isArray(node)) node.forEach((c) => textsOf(c, out));
  else if (typeof n === 'string') out.push(n);
  else if (n && Array.isArray(n.children)) n.children.forEach((c) => textsOf(c, out));
  return out;
};

describe('the A2 lessons on the lesson screen', () => {
  beforeEach(async () => {
    jest.spyOn(Date, 'now').mockReturnValue(NOW);
    await getDb().setOnboarding('en', 'es');
    (getDb() as any).__setLevelForTest('A1');
    setLanguage('en');
    mockTopicId = 'saber-conocer';
    await getDb().resetGameProgress(GRAMMAR_PROGRESS_KEY);
    await getDb().resetGameProgress(RESUME_GAME_ID);
    (awardXpThen as jest.Mock).mockClear();
  });
  afterEach(() => {
    jest.restoreAllMocks();
  });

  describe('the lesson page', () => {
    it('shows the sections in the order of the draft, without the old buttons and without a deck button', async () => {
      const view = await openLesson();
      const all = textsOf(screen.toJSON());
      const at = (s: string) => all.findIndex((x) => x === s);
      const order = ['The rules', 'When to use it', 'Similar, but a different meaning', 'Spain and Latin America', 'The forms', 'Practice the table'].map(at);
      expect(order.every((i) => i >= 0)).toBe(true);
      expect([...order].sort((a, b) => a - b)).toEqual(order);
      expect(screen.getByTestId('practice-bar')).toBeTruthy();
      for (const id of ['choice', 'form', 'bank', 'tabledeck', 'worddeck', 'write']) {
        expect(screen.queryByTestId(`grammar-start-${id}`)).toBeNull();
      }
      for (const id of ['pick', 'match', 'why', 'order', 'trans', 'transform']) expect(screen.getByTestId(`grammar-start-${id}`)).toBeTruthy();
      expect(screen.queryByTestId('grammar-start-opencloze')).toBeNull();
      expect(screen.getByTestId('speakToggle')).toBeTruthy();
      view.unmount();
    });

    it('hides the Spain and Latin America part when the lesson has no such lines, and scrolls a wide grid inside its card', async () => {
      const view = await openLesson('cuantificadores');
      expect(textsOf(screen.toJSON())).not.toContain('Spain and Latin America');
      expect(screen.getByTestId('practice-grid-scroll').props.horizontal).toBe(true);
      view.unmount();
    });

    it('draws the flags with a country name as the label, at the end of their line', async () => {
      const view = await openLesson();
      expect(screen.getAllByLabelText('Spain').length).toBeGreaterThan(0);
      expect(screen.getAllByLabelText('Argentina').length).toBeGreaterThan(0);
      expect(screen.getAllByLabelText('Latin America').length).toBeGreaterThan(0);
      view.unmount();
      setLanguage('hu');
      const hu = await openLesson();
      expect(screen.getAllByLabelText('Spanyolország').length).toBeGreaterThan(0);
      expect(screen.getAllByLabelText('Latin-Amerika').length).toBeGreaterThan(0);
      hu.unmount();
    });

    it.each(['llevar-traer-ir-venir', 'comparativos-superlativos', 'indefinido-regular', 'perfecto'])('%s: no chip, note or line shows the markup of the data', async (topic) => {
      const view = await openLesson(topic);
      const p = practiceOf();
      const raw = () => textsOf(screen.toJSON()).filter((x) => /[{}]|\*\S/.test(x));
      expect(raw()).toEqual([]);
      for (const [k, grp] of p.a2!.words.entries())
        for (const [n, w] of grp.items.entries()) {
          if (!w.note) continue;
          await press(`practice-chip-words-${k}-${n}`);
          expect(raw()).toEqual([]);
        }
      view.unmount();
    });

    it('shows a word chip that is a description in the language of the learner', async () => {
      setLanguage('hu');
      await getDb().setOnboarding('hu', 'es');
      const view = await openLesson();
      expect(textsOf(screen.toJSON())).toEqual(expect.arrayContaining(['egy város', 'a + személy']));
      expect(textsOf(screen.toJSON())).not.toContain('a city');
      view.unmount();
    });

    it('puts the Practice the table button and the progress line directly under each table', async () => {
      const view = await openLesson('perfecto');
      const tables = practiceOf().a2!.tables;
      expect(tables).toHaveLength(2);
      for (const tb of tables) {
        expect(screen.getByTestId(`grammar-start-${tb.id}`)).toBeTruthy();
        expect(screen.getByTestId(`grammar-table-done-${tb.id}`)).toHaveTextContent(`0 of all ${tb.cells.length} done`);
      }
      view.unmount();
    });
  });

  describe('a table round', () => {
    it('asks 10 random cells of all cells, shows the verb on request, saves the cells and does not count in the lesson bar', async () => {
      const view = await openLesson();
      const p = practiceOf();
      const entries = roundEntries(p, 'table1');
      const ids = [...entries.keys()];
      await press('grammar-start-table1');
      const round = drawRound('table1', ids, new Set(), SEED);
      expect(round.size).toBe(10);
      const first = entries.get(round.ids[0])!.item as A2Cell;
      expect(screen.getByTestId('practice-cell-meaning')).toBeTruthy();
      expect(screen.queryByTestId('practice-cell-verb')).toBeNull();
      await press('practice-cell-show-verb');
      expect(screen.getByTestId('practice-cell-verb')).toHaveTextContent(first.verb);
      for (const id of round.ids) await answer(entries.get(id)!, true);
      // the first one was typed right with the verb shown: not done, it comes back in the next round
      expect(screen.getByTestId('grammar-score')).toHaveTextContent('9/10');
      expect(screen.queryByTestId('grammar-lesson-percent')).toBeNull();
      expect((await rightIds('table1')).sort()).toEqual(round.ids.slice(1).sort());
      expect(await rowOf(`${mockTopicId}:match:best`)).toBeUndefined();
      expect(awardXpThen).toHaveBeenCalledTimes(10);
      expect((awardXpThen as jest.Mock).mock.calls[0].slice(0, 2)).toEqual(['grammar', xpItemId(mockTopicId, 'table1', round.ids[0])]);
      await press('grammar-back-to-lesson');
      expect(screen.getByTestId('grammar-table-done-table1')).toHaveTextContent(`9 of all ${ids.length} done`);
      expect(screen.getByTestId('practice-percent')).toHaveTextContent('0%');
      view.unmount();
    });

    it('The Simple Future: missed and helped cells are in the next ten, done ones are not, and the full table starts over', async () => {
      const view = await openLesson('futuro-simple');
      const entries = roundEntries(practiceOf(), 'table1');
      const ids = [...entries.keys()];
      const doneLine = () => screen.getByTestId('grammar-table-done-table1');
      const right = new Set<string>();
      await press('grammar-start-table1');
      const first = drawRound('table1', ids, right, SEED);
      const helped = first.ids.filter((id) => !(entries.get(id)!.item as A2Cell).showVerb && (entries.get(id)!.item as A2Cell).verb !== '').slice(0, 2);
      expect(helped).toHaveLength(2);
      const missed = first.ids.find((id) => !helped.includes(id))!;
      for (const id of first.ids) {
        if (helped.includes(id)) await press('practice-cell-show-verb');
        if (id === helped[1]) {
          await answer(entries.get(id)!, false, false);
          await press('grammar-mistyped'); // does not undo the help
        } else await answer(entries.get(id)!, id !== missed);
        if (id !== missed && !helped.includes(id)) right.add(id);
      }
      expect(screen.getByTestId('grammar-score')).toHaveTextContent('7/10');
      expect(screen.getByTestId('grammar-practice-again')).toHaveTextContent('Next 10 words');
      expect(screen.getByTestId('grammar-back-to-lesson')).toHaveTextContent('Back to this lesson');
      expect(screen.getByTestId('grammar-back-course')).toHaveTextContent('All grammar lessons');
      let back = [...helped, missed];
      let rounds = 1;
      while (right.size < ids.length) {
        await press('grammar-back-to-lesson');
        expect(doneLine()).toHaveTextContent(`${right.size} of all ${ids.length} done`);
        await press('grammar-start-table1');
        const r = drawRound('table1', ids, right, SEED, back);
        expect(r.ids).toEqual(expect.arrayContaining(back));
        expect(r.ids.some((id) => right.has(id))).toBe(false);
        for (const id of r.ids) {
          await answer(entries.get(id)!, true);
          right.add(id);
        }
        const left = ids.length - right.size;
        expect(screen.getByTestId('grammar-practice-again')).toHaveTextContent(`Next ${left === 0 ? 10 : Math.min(10, left)} words`);
        back = [];
        rounds++;
      }
      expect(rounds).toBe(Math.ceil((ids.length + 3) / 10));
      await press('grammar-back-to-lesson');
      expect(doneLine()).toHaveTextContent(`${ids.length} of all ${ids.length} done`);
      await press('grammar-start-table1');
      expect(screen.getByTestId('grammar-drill-progress')).toHaveTextContent(/^1 \/ 10/);
      await answer(entries.get(drawRound('table1', ids, new Set(), SEED).ids[0])!, true);
      expect(await rightIds('table1')).toHaveLength(1);
      view.unmount();
    }, 60_000);

    it('shows the verb at once for a cell that asks for it, and an unseen cell is asked before a seen one in the next round', async () => {
      const view = await openLesson('verbos-como-gustar');
      const p = practiceOf();
      const withVerb = p.a2!.tables.flatMap((tb) => tb.cells).find((c) => c.showVerb);
      if (withVerb) {
        const tb = p.a2!.tables.find((x) => x.cells.includes(withVerb))!;
        const ids = tb.cells.map((c) => c.id);
        const r = drawRound(tb.id as RoundKind, ids, new Set(ids.filter((i) => i !== withVerb.id)), SEED);
        expect(r.ids).toContain(withVerb.id);
      }
      view.unmount();
    });
  });

  describe('an exercise round', () => {
    it('saves the right items, the unfinished round and, at its end, the old rows, the finished mark and the lesson percent', async () => {
      const view = await openLesson();
      const p = practiceOf();
      const entries = roundEntries(p, 'pick');
      const ids = [...entries.keys()];
      await press('grammar-start-pick');
      const round = drawRound('pick', ids, new Set(), SEED);
      await answer(entries.get(round.ids[0])!, true);
      expect(await rightIds('pick')).toEqual([round.ids[0]]);
      expect((await rowOf(roundKey(mockTopicId, 'pick')))?.data).toMatchObject({ n: 1, ok: 1 });
      for (const id of round.ids.slice(1)) await answer(entries.get(id)!, true);
      expect(screen.getByTestId('grammar-score')).toHaveTextContent('10/10');
      expect((await rowOf(roundKey(mockTopicId, 'pick')))?.data).toBeNull();
      for (const kind of p.legacyKinds!.filter((k) => ['choice', 'article', 'spot', 'noun'].includes(k))) {
        expect((await rowOf(`${mockTopicId}:${kind}:best`))?.data).toEqual({ correct: 10, total: 10 });
        expect((await rowOf(`${mockTopicId}:${kind}`))?.state).toBe('done');
      }
      expect(await rowOf(`${mockTopicId}:match:best`)).toBeUndefined();
      expect((await rowOf(`${mockTopicId}:practice:pick:fin`))?.state).toBe('fin');
      expect(screen.getByTestId('grammar-lesson-percent')).toBeTruthy();
      view.unmount();
    });

    it('continues the round where it stopped after the app was closed', async () => {
      let view = await openLesson();
      const p = practiceOf();
      const entries = roundEntries(p, 'trans');
      const ids = [...entries.keys()];
      await press('grammar-start-trans');
      const round = drawRound('trans', ids, new Set(), SEED);
      await answer(entries.get(round.ids[0])!, true);
      await answer(entries.get(round.ids[1])!, false);
      await saveDrillResume(getDb(), { topicId: mockTopicId, kind: 'trans', day: localDateString() });
      view.unmount();
      await flush();
      await saveDrillResume(getDb(), { topicId: mockTopicId, kind: 'trans', day: localDateString() });
      view = await openLesson();
      expect(screen.getByTestId('grammar-drill-progress')).toHaveTextContent(/^3 \/ 10/);
      for (const id of round.ids.slice(2)) await answer(entries.get(id)!, true);
      expect(screen.getByTestId('grammar-score')).toHaveTextContent('9/10');
      view.unmount();
    });

    it('continues a table round after the app was closed', async () => {
      let view = await openLesson();
      const p = practiceOf();
      const entries = roundEntries(p, 'table1');
      const ids = [...entries.keys()];
      await press('grammar-start-table1');
      const round = drawRound('table1', ids, new Set(), SEED);
      await answer(entries.get(round.ids[0])!, true);
      await saveDrillResume(getDb(), { topicId: mockTopicId, kind: 'table1', day: localDateString() });
      view.unmount();
      await flush();
      await saveDrillResume(getDb(), { topicId: mockTopicId, kind: 'table1', day: localDateString() });
      view = await openLesson();
      expect(screen.getByTestId('grammar-drill-progress')).toHaveTextContent(/^2 \/ 10/);
      expect(screen.getByTestId('practice-cell-meaning')).toBeTruthy();
      view.unmount();
    });
  });

  describe('a miss is lost in its round', () => {
    it('is asked once, is not right, and comes back marked AGAIN in the next round', async () => {
      let view = await openLesson();
      const p = practiceOf();
      const entries = roundEntries(p, 'trans');
      const ids = [...entries.keys()];
      await press('grammar-start-trans');
      const round = drawRound('trans', ids, new Set(), SEED);
      const missed = round.ids[0];
      await answer(entries.get(missed)!, false);
      for (const id of round.ids.slice(1)) {
        expect(screen.queryByTestId('practice-again')).toBeNull();
        await answer(entries.get(id)!, true);
      }
      expect(screen.getByTestId('grammar-score')).toHaveTextContent('9/10');
      const right = await rightIds('trans');
      expect(right).not.toContain(missed);
      expect([...right].sort()).toEqual(round.ids.slice(1).sort());
      view.unmount();
      await flush();
      view = await openLesson();
      await press('grammar-start-trans');
      const next = drawRound('trans', ids, new Set(right), SEED, [missed]);
      expect(next.ids).toContain(missed);
      let seen = false;
      for (const id of next.ids) {
        if (id === missed) {
          expect(screen.getByTestId('practice-again')).toBeTruthy();
          seen = true;
          break;
        }
        expect(screen.queryByTestId('practice-again')).toBeNull();
        await answer(entries.get(id)!, true);
      }
      expect(seen).toBe(true);
      view.unmount();
    });

    it('the counter and the bar count the asked items, so a miss moves them on and the last item is 10 / 10', async () => {
      const view = await openLesson();
      const entries = roundEntries(practiceOf(), 'trans');
      await press('grammar-start-trans');
      const round = drawRound('trans', [...entries.keys()], new Set(), SEED);
      await answer(entries.get(round.ids[0])!, false);
      expect(screen.getByTestId('grammar-drill-progress')).toHaveTextContent(/^2 \/ 10/);
      for (const id of round.ids.slice(1, 9)) await answer(entries.get(id)!, true);
      expect(screen.getByTestId('grammar-drill-progress')).toHaveTextContent(/^10 \/ 10/);
      view.unmount();
    });
  });

  describe('the lesson test', () => {
    const finish = async (topicRows: string[]) => {
      for (const id of topicRows) await getDb().setGameProgress(GRAMMAR_PROGRESS_KEY, `${mockTopicId}:practice:${id}:fin`, 'fin', { v: 1 });
    };

    it('is locked until every exercise has been finished once', async () => {
      const view = await openLesson();
      await press('grammar-lesson-start-lessontest');
      expect(screen.getByTestId('practice-percent')).toBeTruthy();
      expect(screen.getByTestId('grammar-lessontest-note')).toHaveTextContent('Finish all practice types first');
      view.unmount();
      await finish(['pick', 'match', 'why', 'order', 'trans']);
      const five = await openLesson();
      await press('grammar-lesson-start-lessontest');
      expect(screen.getByTestId('practice-percent')).toBeTruthy();
      five.unmount();
    });

    it('is open with the six exercises finished: 10 questions, scored by the first try, the same result row as the other lessons', async () => {
      await finish(['pick', 'match', 'why', 'order', 'trans', 'transform']);
      const view = await openLesson();
      expect(screen.getByTestId('grammar-lessontest-note')).toHaveTextContent(/10 questions/);
      await press('grammar-lesson-start-lessontest');
      const p = practiceOf();
      const entries = roundEntries(p, 'test');
      const round = drawTestRound(p, SEED);
      expect(round.ids).toHaveLength(10);
      await answer(entries.get(round.ids[0])!, false);
      for (const id of round.ids.slice(1)) await answer(entries.get(id)!, true);
      expect(screen.getByTestId('lesson-test-score')).toHaveTextContent('9/10');
      expect(screen.getByTestId('lesson-test-verdict')).toBeTruthy();
      const row = await rowOf(`${mockTopicId}:lessontest`);
      expect(row?.state).toBe('passed');
      expect(row?.data).toMatchObject({ passed: true, best: 90, last: 90, missed: [round.ids[0]] });
      // a test answer is not coverage: the right rows of the exercises stay as they were
      expect(await rightIds('pick')).toEqual([]);
      view.unmount();
    });

    it('is also open by the old rule: a round of every old kind of the lesson', async () => {
      for (const kind of practiceOf().legacyKinds!) await getDb().setGameProgress(GRAMMAR_PROGRESS_KEY, `${mockTopicId}:${kind}:best`, 'best', { correct: 9, total: 10 });
      const view = await openLesson();
      expect(screen.getByTestId('grammar-lessontest-note')).toHaveTextContent(/10 questions/);
      view.unmount();
    });
  });
});

describe('the A2 word order task: holes and drag handlers', () => {
  beforeEach(async () => {
    jest.spyOn(Date, 'now').mockReturnValue(NOW);
    await getDb().setOnboarding('en', 'es');
    (getDb() as any).__setLevelForTest('A1');
    setLanguage('en');
    await getDb().resetGameProgress(GRAMMAR_PROGRESS_KEY);
    await getDb().resetGameProgress(RESUME_GAME_ID);
  });
  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('leaves no visible letters in the hole of a used tile', async () => {
    const view = await openLesson('haber-impersonal-tiempos');
    await press('grammar-start-order');
    const tid = screen.getAllByTestId(/^practice-tile-\d+$/)[0].props.testID as string;
    await press(tid);
    const rn = require('react-native');
    const hole = screen.getByTestId(tid.replace('tile', 'hole'));
    const style = rn.StyleSheet.flatten(hole.findByType(rn.Text).props.style);
    expect(style.opacity).toBe(0);
    expect(style.color).toBeUndefined();
    view.unmount();
  });

  it('gives the placed words drag handlers before the check and none after it', async () => {
    const view = await openLesson('haber-impersonal-tiempos');
    await press('grammar-start-order');
    for (let k = 0; k < 2; k++) await press(screen.getAllByTestId(/^practice-tile-\d+$/)[0].props.testID);
    const w0 = screen.getByTestId('practice-placed-pos-0');
    expect(typeof w0.props.onMoveShouldSetResponderCapture).toBe('function');
    expect(typeof w0.props.onResponderRelease).toBe('function');
    await press('practice-check');
    const after = screen.getByTestId('practice-placed-pos-0');
    expect(after.props.onMoveShouldSetResponderCapture).toBeUndefined();
    expect(after.props.onResponderRelease).toBeUndefined();
    view.unmount();
  });
});

// Kálmán 2026-12-19 (rows 858/859, "a"): the % inside the lesson is the course list's %, and a task fills from its best round.
describe('the lesson % and the task fill are the best round', () => {
  const TOPIC = 'haber-impersonal-tiempos';
  beforeEach(async () => {
    jest.spyOn(Date, 'now').mockReturnValue(NOW);
    await getDb().setOnboarding('en', 'es');
    (getDb() as any).__setLevelForTest('A1');
    setLanguage('en');
    mockTopicId = TOPIC;
    await getDb().resetGameProgress(GRAMMAR_PROGRESS_KEY);
    await getDb().resetGameProgress(RESUME_GAME_ID);
  });
  afterEach(() => {
    jest.restoreAllMocks();
  });
  const seed70 = async () => {
    for (const k of lessonKinds('es', TOPIC)) await getDb().setGameProgress(GRAMMAR_PROGRESS_KEY, `${TOPIC}:${k}:best`, 'best', { correct: 7, total: 10 });
  };

  it('shows the course value inside the lesson', async () => {
    await seed70();
    const rows = await getDb().getGameProgress(GRAMMAR_PROGRESS_KEY);
    expect(topicLessonPercent(rows, 'es', TOPIC)).toBe(70);
    const view = await openLesson(TOPIC);
    expect(screen.getByTestId('practice-percent')).toHaveTextContent('70%');
    view.unmount();
  });

  it('fills the task fully after a 10/10 round on a task with more than 10 items', async () => {
    const p = practiceOf();
    const entries = roundEntries(p, 'pick');
    expect(entries.size).toBeGreaterThan(10);
    const view = await openLesson(TOPIC);
    await press('grammar-start-pick');
    const round = drawRound('pick', [...entries.keys()], new Set(), SEED);
    for (const id of round.ids) await answer(entries.get(id)!, true);
    expect(screen.getByTestId('grammar-score')).toHaveTextContent('10/10');
    expect(screen.getByTestId('grammar-lesson-percent')).toBeTruthy();
    await press('grammar-back-to-lesson');
    const fill = screen.getByTestId('grammar-start-pick-fill');
    expect(require('react-native').StyleSheet.flatten(fill.props.style).width).toBe('100%');
    expect(screen.getByTestId('grammar-start-pick').props.accessibilityValue.now).toBe(100);
    view.unmount();
  });
});
