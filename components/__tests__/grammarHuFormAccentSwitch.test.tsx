// A Hungarian form round follows the "accents count" switch like the Spanish one: ON = a missing accent is a wrong answer,
// OFF (the store's default) = the accent-less answer is accepted.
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
  useLocalSearchParams: () => ({ topic: 'allapot-van' }),
}));

import { fireEvent, render, screen } from '@testing-library/react-native';

import GrammarDrill from '../grammar/GrammarDrill';
import { getDb } from '@/lib/database.web';
import { rejectedAnswerLog } from '@/lib/rejectedAnswerLog';
import { lessonFor } from '@/lib/grammar/syllabus';
import { makeFlush } from '@/test-utils/flush';

const flush = makeFlush(3);
const append = rejectedAnswerLog.append as jest.Mock;
const stripAccents = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '');

// plays one Hungarian form round; retries until the drawn item has an accent in its answer, then types it without accents
async function typeAccentLess(): Promise<void> {
  const lesson = lessonFor('hu', 'allapot-van')!;
  const byId = new Map((lesson.items as Record<string, any>[]).map((i) => [i.id, i]));
  for (let attempt = 0; attempt < 40; attempt++) {
    let current = '';
    const view = render(
      <GrammarDrill topic={lesson} learnedLang="hu" contentLang="en" kinds={['form']} onFinish={jest.fn()} onItemChange={(id) => (current = id)} />
    );
    await flush(8);
    const answer = byId.get(current)!.answer as string;
    if (stripAccents(answer) !== answer) {
      fireEvent.changeText(screen.getByTestId('formInput'), stripAccents(answer));
      fireEvent.press(screen.getByTestId('formCheck'));
      await flush();
      view.unmount();
      return;
    }
    view.unmount();
  }
  throw new Error('no accented form item drawn');
}

describe('Hungarian form round and the accent switch', () => {
  beforeEach(async () => {
    jest.clearAllMocks();
    await getDb().setOnboarding('en', 'hu');
  });

  it('switch ON: the accent-less answer is rejected', async () => {
    await getDb().setStrictAccents(true);
    await typeAccentLess();
    expect(append).toHaveBeenCalledTimes(1);
    expect(append.mock.calls[0][0].strictAccents).toBe(true);
  });

  it('switch OFF: the accent-less answer is accepted', async () => {
    await getDb().setStrictAccents(false);
    await typeAccentLess();
    expect(append).not.toHaveBeenCalled();
  });
});
