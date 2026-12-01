// Regression guard (2026-12-01): the learner types the RIGHT answer on every consecutive item of the typed grammar screens,
// the way the screen is played, and EACH item must be graded right (per item, not only the final count). Reported:
// right Spanish preterite answers rejected "already at the 2nd word". A red case here is a right answer the app rejects.
// This file is append-only (CI): add new lessons / screens as new lines at the end, in the case tables.
jest.mock('expo-speech', () => ({
  speak: jest.fn(),
  stop: jest.fn(),
  getAvailableVoicesAsync: jest.fn(async () => []),
}));
jest.mock('@/lib/speech', () => require('@/test-utils/mocks').speechMock());
jest.mock('@/lib/ThemeContext', () => ({
  useTheme: () => ({ theme: 'light' }),
}));
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, left: 0, right: 0, bottom: 0 }),
}));
let mockTopic = 'indefinido-regular';
jest.mock('expo-router', () => ({
  useRouter: () => ({ back: jest.fn(), push: jest.fn(), replace: jest.fn() }),
  usePathname: () => '/grammar',
  useFocusEffect: (cb: () => void) => {
    const { useEffect } = require('react');
    useEffect(cb, [cb]);
  },
  useLocalSearchParams: () => ({ topic: mockTopic }),
}));

import { fireEvent, render, screen, within } from '@testing-library/react-native';

import GrammarDrill from '../grammar/GrammarDrill';
import FormCheckScreen from '@/app/grammar/form-check/[topic]';
import TableDeckScreen from '@/app/grammar/deck/[topic]';
import TenseDrillScreen from '@/app/grammar/tense-drill';
import { getDb } from '@/lib/database.web';
import { buildGrammarRound, grammarRoundItemKind } from '@/lib/games/grammarChoice';
import { TRANSFORM_ROUND_SIZE } from '@/lib/grammar/transformRounds';
import { buildTenseRound } from '@/lib/games/deTenseDrill';
import { formCheckCells, formCheckProgressKey, freshFormCheckState } from '@/lib/grammar/formCheck';
import { setLanguage, t } from '@/lib/i18n';
import { GRAMMAR_PROGRESS_KEY, lessonFor } from '@/lib/grammar/syllabus';
import { askedTableCellsForLesson } from '@/lib/grammar/tableDeck';
import { makeFlush } from '@/test-utils/flush';

const flush = makeFlush(3);
const NOW = 1_700_000_001_000;

type Item = Record<string, any>;

// ---------------------------------------------------------------- GrammarDrill
// what the learner types, and the testIDs of the screen, per kind
const KINDS = ['form', 'transform', 'write', 'dictation', 'opencloze', 'fix', 'bank'] as const;

function typeAndCheck(kind: string, item: Item): { typed: string; expected: string } {
  const press = (id: string) => fireEvent.press(screen.getByTestId(id));
  const type = (id: string, v: string) => fireEvent.changeText(screen.getByTestId(id), v);
  switch (kind) {
    case 'form':
      type('formInput', item.answer);
      press('formCheck');
      press('grammar-next');
      return { typed: item.answer, expected: item.answer };
    case 'transform':
      type('transform-input', item.answer);
      press('transform-check');
      press('transform-next');
      return { typed: item.answer, expected: item.answer };
    case 'write':
    case 'dictation':
      type(`${kind}-input`, item.es);
      press(`${kind}-check`);
      press('grammar-next');
      return { typed: item.es, expected: item.es };
    case 'fix':
      press(`fix-word-${item.wrongIndex}`);
      type('fix-input', item.answer);
      press('fix-check');
      press('grammar-next');
      return { typed: item.answer, expected: item.answer };
    case 'bank':
      type('bank-input', item.answer);
      press('bank-check');
      press('grammar-next');
      return { typed: item.answer, expected: item.answer };
    case 'opencloze':
      (item.answers as string[]).forEach((a, i) => type(`cloze-input-${i}`, a));
      press('cloze-check');
      press('grammar-next');
      return { typed: item.answers.join(' | '), expected: item.answers.join(' | ') };
    default:
      throw new Error(`no player for kind ${kind}`);
  }
}

async function playKind(lang: string, topic: string, contentLang: string, kind: string, strict: boolean) {
  await getDb().setStrictAccents(strict);
  const lesson = lessonFor(lang, topic)!;
  const byId = new Map((lesson.items as Item[]).map((i) => [i.id, i]));
  const onFinish = jest.fn();
  const answered: { id: string; correct: boolean }[] = [];
  let current = '';
  const view = render(
    <GrammarDrill
      topic={lesson}
      learnedLang={lang}
      contentLang={contentLang}
      kinds={[kind as never]}
      onFinish={onFinish}
      onItemChange={(id) => (current = id)}
      onAnswer={(id, correct) => answered.push({ id, correct })}
    />
  );
  await flush(3);
  const typedBy: Record<string, { typed: string; expected: string }> = {};
  for (let guard = 0; guard < 300 && onFinish.mock.calls.length === 0; guard++) {
    const item = byId.get(current)!;
    typedBy[item.id] = typeAndCheck(kind, item);
  }
  const rejected = answered.filter((a) => !a.correct).map((a) => `${a.id} typed=<${typedBy[a.id].typed}> expected=<${typedBy[a.id].expected}>`);
  view.unmount();
  // the round's size, built the way GrammarDrill builds it (a lone transform kind is cut to one batch)
  const pool = buildGrammarRound(lesson, 1).filter((r) => grammarRoundItemKind(r) === kind);
  const roundSize = kind === 'transform' && pool.length > TRANSFORM_ROUND_SIZE ? TRANSFORM_ROUND_SIZE : pool.length;
  // every item of the round reported exactly one answer
  expect({ answers: answered.length, distinct: new Set(answered.map((a) => a.id)).size }).toEqual({ answers: roundSize, distinct: roundSize });
  return { rejected, n: answered.length, onFinish };
}

// [learned language, lesson, content language]: the Spanish preterite lessons for an English and a Hungarian speaker
// (grammar-hu/<lang>/ are overlay sidecars: the Hungarian texts are laid over the same lesson, the answers are the same),
// then one lesson with form items per other learned language
const DRILL_LESSONS: [string, string, string][] = [
  ['es', 'indefinido-regular', 'en'],
  ['es', 'indefinido-irregular', 'en'],
  ['es', 'indefinido-cambios-raiz', 'en'],
  ['es', 'indefinido-10-verbos', 'en'],
  ['es', 'indefinido-regular', 'hu'],
  ['es', 'indefinido-irregular', 'hu'],
  ['es', 'indefinido-cambios-raiz', 'hu'],
  ['es', 'indefinido-10-verbos', 'hu'],
  ['en', 'ability_past', 'es'],
  ['hu', 'allapot-van', 'en'],
  ['de', 'artikel-genus', 'en'],
];

describe.each([true, false])('GrammarDrill, right answers typed, accents count = %s', (strict) => {
  beforeEach(async () => {
    jest.clearAllMocks();
    await getDb().setOnboarding('en', 'es');
  });

  it.each(DRILL_LESSONS)('%s/%s (content %s): every typed kind grades every item right', async (lang, topic, contentLang) => {
    const lesson = lessonFor(lang, topic)!;
    const present = KINDS.filter((k) => (lesson.items as Item[]).some((i) => i.kind === k));
    expect(present).toContain('form');
    const bad: string[] = [];
    for (const kind of present) {
      const { rejected, n, onFinish } = await playKind(lang, topic, contentLang, kind, strict);
      expect(n).toBeGreaterThan(0);
      bad.push(...rejected.map((r) => `[${kind}] ${r}`));
      // (a transform round passes the round's item ids as a third argument)
      if (rejected.length === 0) expect(onFinish.mock.calls[0].slice(0, 2)).toEqual([n, n]);
    }
    expect(bad).toEqual([]);
  });
});

// ---------------------------------------------------------------- the deck, the form check, the tense drill
const SCREEN_LESSONS: [string, string][] = [
  ['indefinido-regular', 'en'],
  ['indefinido-irregular', 'hu'],
];
// the form check is offered for one Spanish topic only (lib/grammar/formCheck.ts FORM_CHECK_TOPICS)
const FORM_CHECK_LESSONS: [string, string][] = [
  ['indefinido-irregular', 'en'],
  ['indefinido-irregular', 'hu'],
];

describe.each([true, false])('deck / form-check, right answers typed, accents count = %s', (strict) => {
  beforeEach(async () => {
    jest.clearAllMocks();
    setLanguage('en');
    await getDb().setStrictAccents(strict);
  });

  it.each(SCREEN_LESSONS)('table deck %s (speaker of %s): 8 consecutive cells are right', async (topic, source) => {
    mockTopic = topic;
    const db = getDb();
    await db.setOnboarding(source as never, 'es');
    (db as any).__setLevelForTest('A1');
    await db.setGameProgress(GRAMMAR_PROGRESS_KEY, `${topic}:tabledeck`, 'progress', { cells: [], resetCount: 0, shuffled: false });
    const cells = askedTableCellsForLesson(lessonFor('es', topic)!, 'es');
    expect(cells.length).toBeGreaterThanOrEqual(8);
    render(<TableDeckScreen />);
    await flush(4);
    const bad: string[] = [];
    for (let i = 0; i < 8; i++) {
      fireEvent.changeText(screen.getByTestId('tabledeck-input'), cells[i].answer);
      fireEvent.press(screen.getByTestId('learn-docked-action'));
      await flush();
      if (!within(screen.getByTestId('tabledeck-result')).queryByText(t().grammar.correct)) bad.push(`${cells[i].id} typed=<${cells[i].answer}> expected=<${cells[i].answer}>`);
      fireEvent.press(screen.getByTestId('learn-docked-action'));
      await flush();
    }
    expect(bad).toEqual([]);
  });

  it.each(FORM_CHECK_LESSONS)('form check %s (speaker of %s): up to 15 consecutive forms are right', async (topic, source) => {
    mockTopic = topic;
    const db = getDb();
    await db.setOnboarding(source as never, 'es');
    const cells = formCheckCells(lessonFor('es', topic));
    await db.setGameProgress(GRAMMAR_PROGRESS_KEY, formCheckProgressKey(topic), 'progress', freshFormCheckState(cells));
    const count = Math.min(15, cells.length);
    expect(count).toBeGreaterThanOrEqual(5);
    render(<FormCheckScreen />);
    await flush(5);
    const bad: string[] = [];
    for (let i = 0; i < count; i++) {
      fireEvent.changeText(screen.getByTestId('formcheck-input'), cells[i].answer);
      fireEvent.press(screen.getByTestId('formcheck-check'));
      await flush();
      if (!String(screen.getByTestId('formcheck-result').props.children).startsWith('✓')) bad.push(`${cells[i].id} typed=<${cells[i].answer}> expected=<${cells[i].answer}>`);
      fireEvent.press(screen.getByTestId('formcheck-check'));
      await flush();
    }
    expect(bad).toEqual([]);
  });

  // the tense drill is the German course's screen (no Spanish preterite there): the Perfekt is its past tense
  it('tense drill, German Perfekt: 10 consecutive forms are right', async () => {
    jest.spyOn(Date, 'now').mockReturnValue(NOW);
    const db = getDb();
    await db.setOnboarding('en', 'de');
    (db as any).__setLevelForTest('A1');
    render(<TenseDrillScreen />);
    await flush(4);
    fireEvent.press(screen.getByTestId('tensedrill-tense-perfekt'));
    fireEvent.press(screen.getByTestId('tensedrill-begin'));
    await flush(4);
    const round = buildTenseRound({ level: 'A1', tense: 'perfekt', seed: NOW % 2147483647 });
    const bad: string[] = [];
    for (const q of round) {
      fireEvent.changeText(screen.getByTestId('tensedrill-input'), q.answer);
      fireEvent.press(screen.getByTestId('tensedrill-dock'));
      await flush();
      if (!screen.queryByTestId('tensedrill-correct')) bad.push(`${q.personLabel} ${q.infinitive} typed=<${q.answer}> expected=<${q.answer}>`);
      fireEvent.press(screen.getByTestId('tensedrill-dock'));
      await flush();
    }
    expect(round.length).toBeGreaterThanOrEqual(5);
    expect(bad).toEqual([]);
    jest.restoreAllMocks();
  });
});
