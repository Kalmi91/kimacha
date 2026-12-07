// Every typed grammar check writes a wrong answer into the rejected-answer log, exactly once, and a right answer writes nothing.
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
jest.mock('@/lib/rejectedAnswerLog', () => ({ rejectedAnswerLog: { append: jest.fn(), exportText: jest.fn(() => '') } }));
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

import { fireEvent, render, screen } from '@testing-library/react-native';

import GrammarDrill from '../grammar/GrammarDrill';
import FormCheckScreen from '@/app/grammar/form-check/[topic]';
import TableDeckScreen from '@/app/grammar/deck/[topic]';
import { getDb } from '@/lib/database.web';
import { rejectedAnswerLog } from '@/lib/rejectedAnswerLog';
import { formCheckCells, formCheckProgressKey, freshFormCheckState } from '@/lib/grammar/formCheck';
import { setLanguage } from '@/lib/i18n';
import { GRAMMAR_PROGRESS_KEY, lessonFor } from '@/lib/grammar/syllabus';
import { askedTableCellsForLesson } from '@/lib/grammar/tableDeck';
import { makeFlush } from '@/test-utils/flush';

const flush = makeFlush(3);
const append = rejectedAnswerLog.append as jest.Mock;
const WRONG = 'zzqq';

type Item = Record<string, any>;

// where each GrammarDrill kind logs
const WHERE: Record<string, string> = { form: 'form', transform: 'transform', write: 'write', dictation: 'dictation', opencloze: 'cloze', fix: 'fix', bank: 'bank' };
const LESSONS: [string, string, string][] = [
  ['es', 'indefinido-regular', 'en'],
  ['es', 'indefinido-irregular', 'en'],
  ['es', 'ser-estar', 'en'],
  ['en', 'ability_past', 'es'],
  ['hu', 'allapot-van', 'en'],
  ['de', 'artikel-genus', 'en'],
];

function answerOnce(kind: string, item: Item, right: boolean) {
  const press = (id: string) => fireEvent.press(screen.getByTestId(id));
  const type = (id: string, v: string) => fireEvent.changeText(screen.getByTestId(id), v);
  const say = (right_: string) => (right ? right_ : WRONG);
  switch (kind) {
    case 'form': type('formInput', say(item.answer)); press('formCheck'); return;
    case 'transform': type('transform-input', say(item.answer)); press('transform-check'); return;
    case 'write':
    case 'dictation': type(`${kind}-input`, say(item.es)); press(`${kind}-check`); return;
    case 'fix': press(`fix-word-${item.wrongIndex}`); type('fix-input', say(item.answer)); press('fix-check'); return;
    case 'bank': type('bank-input', say(item.answer)); press('bank-check'); return;
    case 'opencloze': (item.answers as string[]).forEach((a, i) => type(`cloze-input-${i}`, say(a))); press('cloze-check'); return;
    default: throw new Error(`no player for kind ${kind}`);
  }
}

async function firstItem(lang: string, topic: string, contentLang: string, kind: string, right: boolean) {
  const lesson = lessonFor(lang, topic)!;
  const byId = new Map((lesson.items as Item[]).map((i) => [i.id, i]));
  let current = '';
  const view = render(
    <GrammarDrill topic={lesson} learnedLang={lang} contentLang={contentLang} kinds={[kind as never]} onFinish={jest.fn()} onItemChange={(id) => (current = id)} />
  );
  await flush(8);
  const item = byId.get(current)!;
  answerOnce(kind, item, right);
  await flush();
  view.unmount();
  return item;
}

describe('GrammarDrill kinds', () => {
  beforeEach(async () => {
    jest.clearAllMocks();
    await getDb().setOnboarding('en', 'es');
    await getDb().setStrictAccents(true);
  });

  it('a wrong typed answer is logged once per rejection, a right one never', async () => {
    const covered = new Set<string>();
    for (const [lang, topic, contentLang] of LESSONS) {
      const lesson = lessonFor(lang, topic)!;
      for (const kind of Object.keys(WHERE).filter((k) => (lesson.items as Item[]).some((i) => i.kind === k))) {
        append.mockClear();
        const item = await firstItem(lang, topic, contentLang, kind, false);
        const gaps = kind === 'opencloze' ? (item.answers as string[]).length : 1;
        expect(append).toHaveBeenCalledTimes(gaps);
        const call = append.mock.calls[0][0];
        expect(call.where).toBe(WHERE[kind]);
        expect(call.lang).toBe(lang);
        // the form check follows the accent switch in every language (C3, 2026-12-07) and the log says what it applied; the form round keeps the drill's default (off) except German, which logs true here
        expect([lang, kind, call.strictAccents]).toEqual([lang, kind, kind === 'form' && lang !== 'de' ? false : true]);
        expect(call.typed).toBe(WRONG);
        expect(call.itemId).toContain(item.id);
        expect(typeof call.expected).toBe('string');
        expect(call.expected.length).toBeGreaterThan(0);
        append.mockClear();
        await firstItem(lang, topic, contentLang, kind, true);
        expect(append).not.toHaveBeenCalled();
        covered.add(kind);
      }
    }
    expect([...covered]).toEqual(expect.arrayContaining(['form', 'transform', 'write', 'dictation']));
  });
});

describe('deck and form check', () => {
  beforeEach(async () => {
    jest.clearAllMocks();
    setLanguage('en');
    await getDb().setStrictAccents(true);
  });

  it('table deck logs a wrong cell once and a right one never', async () => {
    const topic = 'indefinido-regular';
    mockTopic = topic;
    const db = getDb();
    await db.setOnboarding('en', 'es');
    (db as any).__setLevelForTest('A1');
    await db.setGameProgress(GRAMMAR_PROGRESS_KEY, `${topic}:tabledeck`, 'progress', { cells: [], resetCount: 0, shuffled: false });
    render(<TableDeckScreen />);
    await flush(4);
    fireEvent.changeText(screen.getByTestId('tabledeck-input'), WRONG);
    fireEvent.press(screen.getByTestId('learn-docked-action'));
    await flush();
    expect(append).toHaveBeenCalledTimes(1);
    expect(append.mock.calls[0][0]).toMatchObject({ where: 'deck', typed: WRONG, lang: 'es', strictAccents: true });
    expect(append.mock.calls[0][0].itemId.startsWith(`${topic}:`)).toBe(true);
  });

  it('table deck logs nothing for a right answer', async () => {
    const topic = 'indefinido-regular';
    mockTopic = topic;
    const db = getDb();
    await db.setOnboarding('en', 'es');
    (db as any).__setLevelForTest('A1');
    await db.setGameProgress(GRAMMAR_PROGRESS_KEY, `${topic}:tabledeck`, 'progress', { cells: [], resetCount: 0, shuffled: false });
    const cells = askedTableCellsForLesson(lessonFor('es', topic)!, 'es');
    render(<TableDeckScreen />);
    await flush(4);
    fireEvent.changeText(screen.getByTestId('tabledeck-input'), cells[0].answer);
    fireEvent.press(screen.getByTestId('learn-docked-action'));
    await flush();
    expect(append).not.toHaveBeenCalled();
  });

  it('form check logs a wrong form once and a right one never', async () => {
    const topic = 'indefinido-irregular';
    mockTopic = topic;
    const db = getDb();
    await db.setOnboarding('en', 'es');
    const cells = formCheckCells(lessonFor('es', topic));
    const fresh = freshFormCheckState(cells);
    await db.setGameProgress(GRAMMAR_PROGRESS_KEY, formCheckProgressKey(topic), 'progress', fresh);
    render(<FormCheckScreen />);
    await flush(5);
    fireEvent.changeText(screen.getByTestId('formcheck-input'), WRONG);
    fireEvent.press(screen.getByTestId('formcheck-check'));
    await flush();
    expect(append).toHaveBeenCalledTimes(1);
    expect(append.mock.calls[0][0]).toMatchObject({ where: 'form-check', typed: WRONG, lang: 'es', strictAccents: true });
    expect(append.mock.calls[0][0].itemId.startsWith(`${topic}:`)).toBe(true);
    fireEvent.press(screen.getByTestId('formcheck-check'));
    await flush();
    append.mockClear();
    fireEvent.changeText(screen.getByTestId('formcheck-input'), cells.find((c) => c.id === fresh.order[1])!.answer);
    fireEvent.press(screen.getByTestId('formcheck-check'));
    await flush();
    expect(append).not.toHaveBeenCalled();
  });
});
