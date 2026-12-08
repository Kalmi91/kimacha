// C3 (2026-12-07): the form-matching task follows the accent switch of the Settings in both directions. The switch is stored
// in the DB and the drill loads it itself; a form-only round used to skip the load and ignored a strict setting.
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
  useLocalSearchParams: () => ({ topic: 'indefinido-regular' }),
}));

import { fireEvent, render, screen } from '@testing-library/react-native';

import GrammarDrill from '../grammar/GrammarDrill';
import { getDb } from '@/lib/database.web';
import { rejectedAnswerLog } from '@/lib/rejectedAnswerLog';
import { lessonFor } from '@/lib/grammar/syllabus';
import { makeFlush } from '@/test-utils/flush';

const flush = makeFlush(3);
const append = rejectedAnswerLog.append as jest.Mock;

type Item = Record<string, any>;
const strip = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '');

// A form-only round of ONE form item of the lesson whose answer carries an accent; the answer is typed without it.
async function formRound(lang: string, topic: string, strict: boolean, typedFor: (answer: string) => string) {
  await getDb().setOnboarding('en', lang);
  await getDb().setStrictAccents(strict);
  const lesson = lessonFor(lang, topic)!;
  const item = (lesson.items as Item[]).find((i) => i.kind === 'form' && !(i.accept ?? []).length && strip(i.answer) !== i.answer && typedFor(i.answer) !== i.answer)!;
  expect(item).toBeDefined();
  append.mockClear();
  const view = render(<GrammarDrill topic={{ ...lesson, items: [item] } as never} learnedLang={lang} contentLang="en" kinds={['form']} onFinish={jest.fn()} />);
  await flush(8);
  fireEvent.changeText(screen.getByTestId('formInput'), typedFor(item.answer));
  fireEvent.press(screen.getByTestId('formCheck'));
  await flush();
  const rejected = append.mock.calls.map((c) => c[0]);
  view.unmount();
  return rejected;
}

describe('form task and the accent switch', () => {
  beforeEach(() => jest.clearAllMocks());

  it('Spanish, switch ON: a missing accent is wrong and the log says strict', async () => {
    const rejected = await formRound('es', 'indefinido-regular', true, strip);
    expect(rejected).toHaveLength(1);
    expect(rejected[0]).toMatchObject({ where: 'form', lang: 'es', strictAccents: true });
  });

  it('Spanish, switch OFF: the missing accent is right', async () => {
    const rejected = await formRound('es', 'indefinido-regular', false, strip);
    expect(rejected).toHaveLength(0);
  });

  it('German stays strict with the switch OFF: a dropped umlaut is wrong', async () => {
    const rejected = await formRound('de', 'aussprache-umlaute', false, (a) => a.replace(/[äöü]/g, (c) => ({ ä: 'a', ö: 'o', ü: 'u' })[c as 'ä']));
    expect(rejected).toHaveLength(1);
    expect(rejected[0]).toMatchObject({ where: 'form', lang: 'de' });
  });

  it('Hungarian, switch ON: a missing accent is wrong and the log says strict', async () => {
    const rejected = await formRound('hu', 'allapot-van', true, strip);
    expect(rejected).toHaveLength(1);
    expect(rejected[0]).toMatchObject({ where: 'form', lang: 'hu', strictAccents: true });
  });

  it('Hungarian, switch OFF: the missing accent is right', async () => {
    const rejected = await formRound('hu', 'allapot-van', false, strip);
    expect(rejected).toHaveLength(0);
  });
});
