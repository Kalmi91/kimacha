// The lesson "Preterite or imperfect?" (indefinido-imperfecto) with its own practice: the lesson page (buttons, bar), a round of
// each of the 8 exercises played from the lesson page to the round end, the saving and the resume.
// Mock pattern: mistakeResume.play.test.tsx.

jest.mock('expo-speech', () => ({
  speak: jest.fn(),
  stop: jest.fn(),
  getAvailableVoicesAsync: jest.fn(async () => []),
}));
jest.mock('@/lib/speech', () => require('@/test-utils/mocks').speechMock());
let mockTopicId = 'indefinido-imperfecto';
jest.mock('expo-router', () => ({
  useRouter: () => ({ back: jest.fn(), push: jest.fn(), replace: jest.fn() }),
  usePathname: () => '/grammar',
  useFocusEffect: (cb: () => void) => {
    const { useEffect } = require('react');
    useEffect(cb, []);
  },
  useLocalSearchParams: () => ({ topic: mockTopicId }),
}));

import { fireEvent, render, screen, within } from '@testing-library/react-native';
import { StyleSheet } from 'react-native';

import { getDb } from '@/lib/database';
import { loadDrillResume, saveDrillResume } from '@/lib/drillResume';
import {
  EXERCISE_IDS,
  answerRound,
  currentId,
  drawRound,
  exerciseOf,
  fromEsAccept,
  practiceFor,
  roundFinished,
  roundKey,
  type ExerciseId,
  type PracticeItem,
  type PracticeRound,
} from '@/lib/grammar/lessonPractice';
import { kindBestKey } from '@/lib/grammar/lessonScore';
import { lessonTestUnlocked } from '@/lib/grammar/lessonTest';
import { GRAMMAR_PROGRESS_KEY, doneGrammarTopicProgress, lessonFor, lessonKinds } from '@/lib/grammar/syllabus';
import { speechLang } from '@/lib/languages';
import { setLanguage } from '@/lib/i18n';
import { speak } from '@/lib/speech';
import { RESUME_GAME_ID } from '@/lib/resumeRoute';
import { localDateString } from '@/lib/usageStats';
import { makeFlush } from '@/test-utils/flush';
import GrammarLessonScreen from '../[topic]';

const flush = makeFlush(4);
const TOPIC = 'indefinido-imperfecto';
const NOW = 1700000000000;
const SEED = NOW % 2147483647;
const practice = practiceFor('es', TOPIC)!;
const lesson = lessonFor('es', TOPIC)!;
const idsOf = (ex: ExerciseId) => exerciseOf(practice, ex).items.map((i) => i.id);
const itemOf = (ex: ExerciseId, id: string) => exerciseOf(practice, ex).items.find((i) => i.id === id) as PracticeItem;
const MISS = { prompt: '', given: null, correct: '' };

const rows = () => getDb().getGameProgress(GRAMMAR_PROGRESS_KEY);
const rowOf = async (itemId: string) => (await rows()).find((r) => r.itemId === itemId);
const rightIds = async (ex: ExerciseId): Promise<string[]> => ((await rowOf(`${TOPIC}:practice:${ex}`))?.data as { right: string[] } | undefined)?.right ?? [];
// every text on the screen (the props such as colours are not text)
const textsOf = (node: unknown): string[] => {
  if (typeof node === 'string') return [node];
  if (Array.isArray(node)) return node.flatMap(textsOf);
  if (node && typeof node === 'object') return textsOf((node as { children?: unknown }).children);
  return [];
};
const widthOf = (testID: string) => StyleSheet.flatten(screen.getByTestId(testID).props.style).width;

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

/** Answers the item on the screen, right or wrong, the way a learner does, up to and including Next. */
async function answerItem(ex: ExerciseId, item: PracticeItem, ok: boolean, next = true) {
  switch (ex) {
    case 'pick': {
      const it = item as { tense: 0 | 1 };
      await press(`practice-option-${ok ? it.tense : 1 - it.tense}`);
      break;
    }
    case 'choice': {
      const it = item as { correct: number; options: string[] };
      await press(`practice-option-${ok ? it.correct : (it.correct + 1) % it.options.length}`);
      break;
    }
    case 'match':
      await press(`practice-option-${ok ? 0 : 1}`);
      break;
    case 'why': {
      const it = item as { correct: number; options: unknown[] };
      await press(`practice-option-${ok ? it.correct : (it.correct + 1) % it.options.length}`);
      break;
    }
    case 'order': {
      const it = item as { accept: string[][]; extra: string[] };
      const n = it.accept[0].length;
      if (ok) for (let i = 0; i < n; i++) await press(`practice-tile-${i}`);
      else await press(`practice-tile-${n}`);
      await press('practice-check');
      break;
    }
    case 'trans': {
      const it = item as { dir: string; accept: string[] };
      const right = it.dir === 'toEs' ? it.accept[0] : fromEsAccept(item as never, 'en')[0];
      await type('practice-input', ok ? right : 'zzz');
      await press('practice-check');
      break;
    }
    case 'opencloze': {
      const it = item as { answers: string[][] };
      for (let i = 0; i < it.answers.length; i++) await type(`practice-gap-${i}`, ok ? it.answers[i][0] : 'zzz');
      await press('practice-check');
      break;
    }
    case 'transform': {
      const it = item as { accept: string[] };
      await type('practice-input', ok ? it.accept[0] : 'zzz');
      await press('practice-check');
      break;
    }
  }
  if (next) await press('practice-next');
}

/** One whole round from the first item to the round end; `firstWrong` answers the first item wrong. Returns the played queue. */
async function playRound(ex: ExerciseId, right: Set<string>, firstWrong: boolean, missed: string[] = []): Promise<PracticeRound> {
  let model = drawRound(ex, idsOf(ex), right, SEED, missed);
  let step = 0;
  while (!roundFinished(model)) {
    const id = currentId(model)!;
    // an item missed in the previous round comes back marked AGAIN
    expect(screen.queryByTestId('practice-again') !== null).toBe(model.bad.includes(id) || (model.again ?? []).includes(id));
    const ok = !(firstWrong && step === 0);
    await answerItem(ex, itemOf(ex, id), ok);
    model = answerRound(model, ok, MISS);
    step++;
  }
  return model;
}

async function startExercise(ex: ExerciseId) {
  await press(`grammar-start-${ex}`);
}
async function backToLesson() {
  await press('grammar-back-to-lesson');
}

async function clearAll() {
  await getDb().resetGameProgress(GRAMMAR_PROGRESS_KEY);
  await getDb().resetGameProgress(RESUME_GAME_ID);
}

describe('lesson "Preterite or imperfect?": its own practice', () => {
  beforeEach(async () => {
    jest.spyOn(Date, 'now').mockReturnValue(NOW);
    mockTopicId = TOPIC;
    await getDb().setOnboarding('en', 'es');
    (getDb() as any).__setLevelForTest('A1');
    setLanguage('en');
    await clearAll();
    (speak as jest.Mock).mockClear();
  });
  afterEach(() => {
    jest.restoreAllMocks();
    setLanguage('en');
  });

  describe('the lesson page', () => {
    it('shows the 8 exercise buttons in the order and with the names of the data, after the lesson test button', async () => {
      const view = await openLesson();
      const ids = screen.getAllByTestId(/^(grammar-lesson-start-lessontest|grammar-start-[a-z]+)$/).map((n) => n.props.testID);
      expect(ids).toEqual(['grammar-lesson-start-lessontest', ...EXERCISE_IDS.map((id) => `grammar-start-${id}`)]);
      expect(EXERCISE_IDS).toEqual(['pick', 'choice', 'match', 'why', 'order', 'trans', 'opencloze', 'transform']);
      const names = EXERCISE_IDS.map((id) => screen.getByTestId(`grammar-start-${id}`).props.accessibilityLabel);
      expect(names).toEqual(['Preterite or imperfect?', 'Sentences', 'Matching', 'Why?', 'Word order', 'Translate', 'Fill the text', 'Sentence rewrite']);
      expect(screen.getByTestId('grammar-lesson-start-lessontest').props.accessibilityState.disabled).toBe(true);
      view.unmount();
    });

    it('has no word bank, Find and fix, table or word deck button here, and keeps them on another lesson', async () => {
      let view = await openLesson();
      for (const id of ['bank', 'fix', 'tabledeck', 'worddeck', 'form', 'spot', 'write']) expect(screen.queryByTestId(`grammar-start-${id}`)).toBeNull();
      view.unmount();
      await flush();
      mockTopicId = 'presente-regular';
      view = await openLesson();
      expect(screen.getByTestId('grammar-start-choice')).toBeTruthy();
      expect(screen.queryByTestId('grammar-start-pick')).toBeNull();
      expect(screen.queryByTestId('practice-bar')).toBeNull();
      expect(screen.queryByTestId('grammar-start-tabledeck') ?? screen.queryByTestId('grammar-start-worddeck') ?? screen.queryByTestId('grammar-start-bank')).toBeTruthy();
      view.unmount();
    });

    it('keeps the back button, the level, the reading XP chip and the read-aloud button, and the bar starts at 0%', async () => {
      const view = await openLesson();
      expect(screen.getByLabelText('Back')).toBeTruthy();
      expect(screen.getByText(lesson.level)).toBeTruthy();
      expect(screen.getByTestId('lesson-reading-xp')).toBeTruthy();
      expect(screen.getByTestId('speakToggle')).toBeTruthy();
      expect(screen.getByTestId('practice-percent')).toHaveTextContent('0%');
      expect(screen.getByTestId('practice-bar').props.accessibilityValue).toMatchObject({ now: 0 });
      for (const id of EXERCISE_IDS) expect(screen.queryByTestId(`grammar-start-${id}-fill`)).toBeNull();
      view.unmount();
    });

    it('shows the rules, the words per tense, the changing verbs and the forms table of the lesson', async () => {
      const view = await openLesson();
      expect(screen.getByText('Preterite: what happened')).toBeTruthy();
      expect(screen.getByText('Imperfect: how it was')).toBeTruthy();
      fireEvent.press(screen.getByTestId('practice-chip-words-0-1'));
      expect(screen.getByTestId('practice-say-0')).toHaveTextContent('Anteayer llamé a mi madre.');
      fireEvent.press(screen.getByTestId('practice-chip-change-1'));
      expect(screen.getByTestId('practice-change')).toHaveTextContent(/supe/);
      expect(screen.getByTestId('practice-chip-forms-1')).toBeTruthy();
      view.unmount();
    });

    describe('the forms card (read from the lesson\'s own ind-imp tables)', () => {
      const tables = lesson.body.flatMap((b) => (b.kind === 'table' && b.forms ? [b] : []));
      const cellsOf = (t: 0 | 1) => screen.getAllByTestId(`practice-form-${t}`);

      it('has a chip per verb in the order hablar, comer, ser, ir, tener, hacer; each shows that verb\'s six rows, vosotros included, and no cell of the verb before', async () => {
        const view = await openLesson();
        expect(tables.map((b) => b.forms![0].verb)).toEqual(['hablar', 'comer', 'ser', 'ir', 'tener', 'hacer']);
        tables.forEach((b, i) => {
          fireEvent.press(screen.getByTestId(`practice-chip-forms-${i}`));
          expect(cellsOf(0)).toHaveLength(b.rows.length);
          expect(cellsOf(1)).toHaveLength(b.rows.length);
          b.rows.forEach((row, r) => {
            expect(cellsOf(0)[r]).toHaveTextContent(String(row[1]));
            expect(cellsOf(1)[r]).toHaveTextContent(String(row[2]));
          });
          expect(screen.getByTestId('practice-forms')).toHaveTextContent(/vosotros/);
          const others = tables.filter((_, k) => k !== i).flatMap((o) => o.rows.flatMap((row) => [String(row[1]), String(row[2])]));
          const mine = new Set(b.rows.flatMap((row) => [String(row[1]), String(row[2])]));
          for (const f of others) if (!mine.has(f)) expect(screen.getByTestId('practice-forms')).not.toHaveTextContent(new RegExp(`(^|[^\\p{L}])${f}([^\\p{L}]|$)`, 'u'));
        });
        view.unmount();
      });

      it('only shows tables with exactly the columns person, preterite, imperfect, and no table of words by row', () => {
        expect(tables).toHaveLength(6);
        for (const b of tables) {
          expect(b.formsByRow).toBeFalsy();
          expect(b.header).toHaveLength(3);
          expect(b.forms).toHaveLength(2);
          for (const row of b.rows) expect(row).toHaveLength(3);
        }
      });

      it('has exactly two column headers, the tense names, in the tense colours, with the verb not in the header', async () => {
        const view = await openLesson();
        expect(screen.getAllByTestId(/^practice-forms-head-/)).toHaveLength(2);
        expect(screen.getByTestId('practice-forms-head-0')).toHaveTextContent(/^Preterite$/);
        expect(screen.getByTestId('practice-forms-head-1')).toHaveTextContent(/^Imperfect$/);
        const c0 = StyleSheet.flatten(screen.getByTestId('practice-forms-head-0').props.style).color;
        const c1 = StyleSheet.flatten(screen.getByTestId('practice-forms-head-1').props.style).color;
        expect(c0).not.toEqual(c1);
        // the same colours as the rules above
        const rule0 = StyleSheet.flatten(screen.getByText('Preterite: what happened').props.style).color;
        expect(c0).toEqual(rule0);
        view.unmount();
      });

      it('colours the changing part of each form by tense and leaves the stem muted', async () => {
        const view = await openLesson();
        const col = (el: { props: Record<string, any> }) => (StyleSheet.flatten(el.props.style) as { color: string }).color;
        const head0 = col(screen.getByTestId('practice-forms-head-0'));
        const head1 = col(screen.getByTestId('practice-forms-head-1'));
        const p = within(cellsOf(0)[0]);
        expect(col(p.getByText('é'))).toEqual(head0);
        expect(p.getByText('habl').props.style).toBeUndefined();
        expect(col(cellsOf(0)[0])).not.toEqual(head0);
        const i = within(cellsOf(1)[0]);
        expect(col(i.getByText('aba'))).toEqual(head1);
        view.unmount();
      });

      it.each([['en', 'Preterite', 'Imperfect'], ['hu', 'Indefinido', 'Imperfecto'], ['de', 'Indefinido', 'Imperfekt']] as const)('%s content: the headers are the tense names of that language', async (lang, a, b) => {
        await getDb().setOnboarding(lang, 'es');
        setLanguage(lang);
        const view = await openLesson();
        expect(screen.getByTestId('practice-forms-head-0')).toHaveTextContent(new RegExp(`^${a}$`));
        expect(screen.getByTestId('practice-forms-head-1')).toHaveTextContent(new RegExp(`^${b}$`));
        view.unmount();
      });

      it('has the Spanish tense names for the Spanish content', () => {
        expect(practice.page.tenseNames.map((n) => n.es)).toEqual(['Indefinido', 'Imperfecto']);
      });
    });
  });

  describe('a round of each exercise, from the lesson page to the round end', () => {
    it.each(EXERCISE_IDS)('%s: right at the first try, then a retake with the first item wrong (the miss is lost, the score counts the first try)', async (ex) => {
      const view = await openLesson();
      await startExercise(ex);
      const first = await playRound(ex, new Set(), false);
      const size = first.size;
      expect(screen.getByTestId('grammar-score')).toHaveTextContent(`${size}/${size}`);
      // the right items are saved, the finished round is cleared
      expect((await rightIds(ex)).sort()).toEqual([...first.ids].sort());
      expect((await rowOf(`${TOPIC}:practice:${ex}:round`))?.data ?? null).toBeNull();
      // the old kinds' rows are written too
      const legacy = ex !== 'pick' && ex !== 'trans';
      expect(await rowOf(`${TOPIC}:${ex}`)).toEqual(legacy ? expect.objectContaining({ state: 'done' }) : undefined);
      expect((await rowOf(kindBestKey(TOPIC, ex as 'choice')))?.data).toEqual(legacy ? { correct: size, total: size } : undefined);

      // retake, the first item wrong
      fireEvent.press(screen.getByTestId('grammar-practice-again'));
      await flush();
      const second = await playRound(ex, new Set(first.ids), true);
      expect(second.bad).toHaveLength(1);
      expect(screen.getByTestId('grammar-score')).toHaveTextContent(`${size - 1}/${size}`);
      expect(screen.getAllByTestId('grammar-mistake')).toHaveLength(1);
      // the missed item is lost: right only if it was already right in the first round
      const right = new Set(await rightIds(ex));
      for (const id of second.ids) expect(right.has(id)).toBe(id !== second.bad[0] || first.ids.includes(id));
      view.unmount();
    });

    it('reads the right sentence aloud after an answer, right or wrong', async () => {
      const view = await openLesson();
      await startExercise('choice');
      const model = drawRound('choice', idsOf('choice'), new Set(), SEED);
      const item = itemOf('choice', currentId(model)!) as { sentence: string; options: string[]; correct: number };
      await answerItem('choice', item as PracticeItem, false, false);
      expect(speak).toHaveBeenCalledWith(item.sentence.replace('___', item.options[item.correct]), speechLang('es'));
      view.unmount();
    });
  });

  describe('progress on the lesson page', () => {
    it('after a round the button fills by the share of different right items and the bar shows the average, also after reopening', async () => {
      let view = await openLesson();
      await startExercise('choice');
      await playRound('choice', new Set(), false);
      await backToLesson();
      const share = 1; // a 10/10 round fills the task (2026-12-19: the best round, not the item coverage)
      expect(widthOf('grammar-start-choice-fill')).toBe(`${share * 100}%`);
      expect(screen.queryByTestId('grammar-start-match-fill')).toBeNull();
      const pct = Math.round(100 / lessonKinds('es', TOPIC).length); // the lesson % of the course list
      expect(screen.getByTestId('practice-percent')).toHaveTextContent(`${pct}%`);
      expect(widthOf('practice-bar-fill')).toBe(`${pct}%`);
      expect(pct).toBeGreaterThan(0);
      view.unmount();
      await flush();

      view = await openLesson();
      expect(widthOf('grammar-start-choice-fill')).toBe(`${share * 100}%`);
      expect(screen.getByTestId('practice-percent')).toHaveTextContent(`${pct}%`);
      expect(screen.getByTestId('grammar-start-choice').props.accessibilityValue).toMatchObject({ now: Math.round(share * 100) });
      view.unmount();
    });

    it('a wrong answer first does not lower a button that was filled', async () => {
      let view = await openLesson();
      await startExercise('match');
      const first = await playRound('match', new Set(), false);
      view.unmount();
      await flush();
      view = await openLesson();
      const before = widthOf('grammar-start-match-fill');
      await startExercise('match');
      await playRound('match', new Set(first.ids), true);
      await backToLesson();
      expect(widthOf('grammar-start-match-fill')).not.toBe('0%');
      expect(Number.parseFloat(widthOf('grammar-start-match-fill') as string)).toBeGreaterThanOrEqual(Number.parseFloat(before as string));
      view.unmount();
    });
  });

  describe('leaving and resuming', () => {
    it('leaving mid-round with X and coming back resumes at the item where it stopped, with the misses kept', async () => {
      let view = await openLesson();
      await startExercise('pick');
      const model = drawRound('pick', idsOf('pick'), new Set(), SEED);
      await answerItem('pick', itemOf('pick', model.ids[0]), true);
      await answerItem('pick', itemOf('pick', model.ids[1]), false);
      await press('grammar-back');
      expect(screen.getByTestId('grammar-start-pick')).toBeTruthy();
      await startExercise('pick');
      expect(screen.getByTestId('grammar-drill-progress')).toHaveTextContent(/^3 \/ 10/);
      // the queue continues: item 3 next; the missed second item is not asked again in this round
      const saved = (await rowOf(roundKey(TOPIC, 'pick')))?.data as { ids: string[]; n: number; ok: number; bad: string[] };
      expect(saved).toMatchObject({ n: 2, ok: 1, bad: [model.ids[1]] });
      expect(saved.ids).toHaveLength(10);
      expect(saved.ids.filter((id) => id === model.ids[1])).toHaveLength(1);
      view.unmount();
    });

    it('after the app was closed the lesson opens in the exercise at the saved item', async () => {
      let view = await openLesson();
      await startExercise('transform');
      const model = drawRound('transform', idsOf('transform'), new Set(), SEED);
      await answerItem('transform', itemOf('transform', model.ids[0]), true);
      await answerItem('transform', itemOf('transform', model.ids[1]), true);
      expect(await loadDrillResume(getDb())).toEqual({ topicId: TOPIC, kind: 'transform', day: localDateString() });
      // the app is killed: nothing is cleaned up, the save of the exercise stays
      await saveDrillResume(getDb(), { topicId: TOPIC, kind: 'transform', day: localDateString() });
      view.unmount();
      await flush();
      await saveDrillResume(getDb(), { topicId: TOPIC, kind: 'transform', day: localDateString() });
      view = await openLesson();
      expect(screen.queryByTestId('grammar-start-transform')).toBeNull();
      expect(screen.getByTestId('grammar-drill-progress')).toHaveTextContent(/^3 \/ 5/);
      // finishing the round from there scores the whole round
      for (const id of model.ids.slice(2)) await answerItem('transform', itemOf('transform', id), true);
      expect(screen.getByTestId('grammar-score')).toHaveTextContent('5/5');
      view.unmount();
    });

    it('a saved exercise of the old kinds does not open an exercise of this lesson', async () => {
      await saveDrillResume(getDb(), { topicId: TOPIC, kind: 'bank', day: localDateString() });
      const view = await openLesson();
      expect(screen.getByTestId('grammar-start-pick')).toBeTruthy();
      view.unmount();
    });

    it('an abandoned round of the old kind (the `:run` row) is neither loaded nor does it break the new round, and the round end clears it', async () => {
      await getDb().setGameProgress(GRAMMAR_PROGRESS_KEY, `${TOPIC}:choice:run`, 'run', { seed: 5, ids: ['x', 'y'], index: 1, correct: 1, mistakes: [] });
      await getDb().setGameProgress(GRAMMAR_PROGRESS_KEY, `${TOPIC}:practice:choice:round`, 'round', { v: 1, junk: true });
      const view = await openLesson();
      await startExercise('choice');
      expect(screen.getByTestId('grammar-drill-progress')).toHaveTextContent(/^1 \/ 10/);
      const first = await playRound('choice', new Set(), false);
      expect(screen.getByTestId('grammar-score')).toHaveTextContent(`${first.size}/${first.size}`);
      // the round end clears the old abandoned run row, as the old finish() did
      expect((await rowOf(`${TOPIC}:choice:run`))?.data ?? null).toBeNull();
      view.unmount();
    });
  });

  describe('the old state keeps working', () => {
    it('perfect rounds of the lesson kinds give the done tick and unlock the lesson test, as the old drills did', async () => {
      const view = await openLesson();
      const scored = ['choice', 'match', 'why', 'transform'] as const;
      for (const [i, ex] of scored.entries()) {
        expect(lessonTestUnlocked(lesson, await rows(), TOPIC)).toBe(false);
        expect(screen.getByTestId('grammar-lesson-start-lessontest').props.accessibilityState.disabled).toBe(true);
        await startExercise(ex);
        await playRound(ex, new Set(), false);
        await backToLesson();
        expect(doneGrammarTopicProgress('es', await rows()).has(TOPIC)).toBe(i === scored.length - 1);
      }
      expect(lessonTestUnlocked(lesson, await rows(), TOPIC)).toBe(true);
      expect(screen.getByTestId('grammar-lesson-start-lessontest').props.accessibilityState.disabled).toBeFalsy();
      view.unmount();
    });

    it('rows the learner already has (old best and done rows) still unlock the test and are not lowered by a worse round', async () => {
      for (const k of ['choice', 'match', 'why', 'transform']) {
        await getDb().setGameProgress(GRAMMAR_PROGRESS_KEY, kindBestKey(TOPIC, k as 'choice'), 'best', { correct: 9, total: 10 });
        await getDb().setGameProgress(GRAMMAR_PROGRESS_KEY, `${TOPIC}:${k}`, 'done', { correct: 9, total: 10 });
      }
      const view = await openLesson();
      expect(screen.getByTestId('grammar-lesson-start-lessontest').props.accessibilityState.disabled).toBeFalsy();
      await startExercise('choice');
      await playRound('choice', new Set(), true);
      expect((await rowOf(kindBestKey(TOPIC, 'choice')))?.data).toEqual({ correct: 9, total: 10 });
      view.unmount();
    });
  });

  describe('transform', () => {
    it('names the tense with its word and no parentheses, and the feedback shows "vamos → fuimos" style', async () => {
      const view = await openLesson();
      await startExercise('transform');
      const model = drawRound('transform', idsOf('transform'), new Set(), SEED);
      for (const id of model.ids) {
        const item = itemOf('transform', id) as { tense: 0 | 1; from: string; to: string; accept: string[] };
        const tense = item.tense === 0 ? 'preterite' : 'imperfect';
        expect(screen.getByTestId('practice-ask')).toHaveTextContent(`Put this in the ${tense}`);
        await answerItem('transform', item as PracticeItem, true, false);
        expect(screen.getByTestId('practice-feedback')).toHaveTextContent(new RegExp(`${item.from} → ${item.to}`));
        expect(textsOf(screen.toJSON()).join(' ')).not.toMatch(/[()]/);
        await press('practice-next');
      }
      view.unmount();
    });

    it('says nothing but the tense word after "Put this in the" (no description of the tense)', async () => {
      const view = await openLesson();
      await startExercise('transform');
      expect(screen.getByTestId('practice-ask').props.children.map((c: unknown) => (typeof c === 'string' ? c : '')).join('')).toBe('Put this in the ');
      view.unmount();
    });
  });

  describe('content language', () => {
    it('with Hungarian as the learner language the page and the round use the hu texts (en where a text is missing) and the hu UI strings', async () => {
      await getDb().setOnboarding('hu', 'es');
      setLanguage('hu');
      const view = await openLesson();
      const hu = (x: { en: string; hu?: string }) => x.hu ?? x.en;
      expect(screen.getByText(hu(practice.page.rules[0].title))).toBeTruthy();
      expect(screen.getByTestId('grammar-start-why').props.accessibilityLabel).toBe(hu(exerciseOf(practice, 'why').title));
      await startExercise('why');
      const model = drawRound('why', idsOf('why'), new Set(), SEED);
      const item = itemOf('why', model.ids[0]) as { target: string };
      expect(screen.getByText(`Miért «${item.target}»?`)).toBeTruthy();
      view.unmount();
    });
  });
});

describe('the Preterite or imperfect? word order task: holes and drag handlers', () => {
  beforeEach(async () => {
    jest.spyOn(Date, 'now').mockReturnValue(NOW);
    mockTopicId = TOPIC;
    await getDb().setOnboarding('en', 'es');
    (getDb() as any).__setLevelForTest('A1');
    setLanguage('en');
    await clearAll();
  });
  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('leaves no visible letters in the hole of a used tile', async () => {
    const view = await openLesson();
    await startExercise('order');
    const tid = screen.getAllByTestId(/^practice-tile-\d+$/)[0].props.testID as string;
    await press(tid);
    const rn = require('react-native');
    const hole = screen.getByTestId(tid.replace('tile', 'hole'));
    const style = StyleSheet.flatten(hole.findByType(rn.Text).props.style);
    expect(style.opacity).toBe(0);
    expect(style.color).toBeUndefined();
    view.unmount();
  });

  it('gives the placed words drag handlers before the check and none after it', async () => {
    const view = await openLesson();
    await startExercise('order');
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
