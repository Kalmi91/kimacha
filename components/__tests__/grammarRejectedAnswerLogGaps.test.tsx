// Rejected-answer log: the noun, fix (tapped wrong word), dictation and tense-drill checks.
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
jest.mock('expo-router', () => ({
  useRouter: () => ({ back: jest.fn(), push: jest.fn(), replace: jest.fn() }),
  usePathname: () => '/grammar',
  useFocusEffect: (cb: () => void) => {
    const { useEffect } = require('react');
    useEffect(cb, [cb]);
  },
  useLocalSearchParams: () => ({ topic: 'x' }),
}));

import { fireEvent, render, screen } from '@testing-library/react-native';

import GrammarDrill from '../grammar/GrammarDrill';
import TenseDrillScreen from '@/app/grammar/tense-drill';
import { getDb } from '@/lib/database.web';
import { rejectedAnswerLog } from '@/lib/rejectedAnswerLog';
import { lessonFor } from '@/lib/grammar/syllabus';
import { makeFlush } from '@/test-utils/flush';

const flush = makeFlush(3);
const append = rejectedAnswerLog.append as jest.Mock;
const WRONG = 'zzqq';
type Item = Record<string, any>;

async function play(lang: string, topic: string, kind: string, act: (item: Item) => void) {
  const lesson = lessonFor(lang, topic)!;
  const byId = new Map((lesson.items as Item[]).map((i) => [i.id, i]));
  let current = '';
  const view = render(
    <GrammarDrill topic={lesson} learnedLang={lang} contentLang="en" kinds={[kind as never]} onFinish={jest.fn()} onItemChange={(id) => (current = id)} />
  );
  await flush(8);
  const item = byId.get(current)!;
  act(item);
  await flush();
  view.unmount();
  return item;
}
const press = (id: string) => fireEvent.press(screen.getByTestId(id));
const type = (id: string, v: string) => fireEvent.changeText(screen.getByTestId(id), v);
// a word of the faulty sentence that is not the faulty one
const otherWord = (item: Item) => [...Array(40).keys()].find((i) => i !== item.wrongIndex && screen.queryByTestId(`fix-word-${i}`))!;

beforeEach(async () => {
  jest.clearAllMocks();
  await getDb().setOnboarding('en', 'es');
  await getDb().setStrictAccents(true);
});

it('noun: a wrong typed answer is logged once with the raw text', async () => {
  const item = await play('es', 'sustantivo-numero', 'noun', () => { type('noun-input', WRONG); press('noun-check'); });
  expect(append).toHaveBeenCalledTimes(1);
  expect(append.mock.calls[0][0]).toMatchObject({ where: 'noun', typed: WRONG, lang: 'es', strictAccents: true });
  expect(append.mock.calls[0][0].itemId).toContain(item.id);
});

it('fix: right text after a tapped wrong word is logged as fix+tap; all right logs nothing', async () => {
  const first = await play('es', 'indefinido-regular', 'fix', (item) => {
    press(`fix-word-${otherWord(item)}`);
    press(`fix-word-${item.wrongIndex}`);
    type('fix-input', item.answer);
    press('fix-check');
  });
  expect(append).toHaveBeenCalledTimes(1);
  expect(append.mock.calls[0][0]).toMatchObject({ where: 'fix+tap', lang: 'es', typed: first.answer });
  append.mockClear();
  await play('es', 'indefinido-regular', 'fix', (item) => {
    press(`fix-word-${item.wrongIndex}`);
    type('fix-input', item.answer);
    press('fix-check');
  });
  expect(append).not.toHaveBeenCalled();
});

it('dictation: a wrong typed sentence is logged once with the item sentence as expected', async () => {
  const item = await play('es', 'ser-estar', 'dictation', () => { type('dictation-input', WRONG); press('dictation-check'); });
  expect(append).toHaveBeenCalledTimes(1);
  expect(append.mock.calls[0][0]).toMatchObject({ where: 'dictation', typed: WRONG, expected: item.es });
});

it('tense drill: a wrong typed answer is logged once with lang de', async () => {
  const db = getDb();
  await db.setOnboarding('en', 'de');
  await db.setStrictAccents(true);
  (db as any).__setLevelForTest('A1');
  render(<TenseDrillScreen />);
  await flush(4);
  press('tensedrill-tense-perfekt');
  press('tensedrill-begin');
  await flush(4);
  type('tensedrill-input', WRONG);
  press('tensedrill-dock');
  await flush();
  expect(append).toHaveBeenCalledTimes(1);
  expect(append.mock.calls[0][0]).toMatchObject({ where: 'tense-drill', typed: WRONG, lang: 'de', strictAccents: true });
});
