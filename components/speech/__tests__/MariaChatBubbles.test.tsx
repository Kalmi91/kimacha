// An answer of several lines on the real screen: one bubble per line, a new one comes bubble by bubble, an old one at once.

jest.mock('@/lib/speech', () => ({ ...require('@/test-utils/mocks').speechMock(), stop: jest.fn() }));
jest.mock('expo-router', () => require('@/test-utils/mocks').focusEffectRouterMock());
jest.mock('@/lib/buildFlavor', () => ({ IS_PLAY_BUILD: false, FEEDBACK_URL: 'https://example.test/feedback' }));
jest.mock('@/lib/speech/talk/config', () => ({
  ...jest.requireActual('@/lib/speech/talk/config'),
  talkAvailable: jest.fn(() => true),
  talkKey: () => 'test-key',
}));
jest.mock('expo-notifications', () => require('@/test-utils/notifications').notificationsMock());

import { act, fireEvent, render } from '@testing-library/react-native';

import { REVEAL_MS } from '@/components/speech/MariaChat';
import SpeechTab from '@/components/speech/SpeechTab';
import { getDb } from '@/lib/database';
import { saveResumeValue } from '@/lib/resumeStore';
import { resetTapsForTest } from '@/lib/speech/chat/tap';
import { ThemeProvider } from '@/lib/ThemeContext';
import { makeFlush } from '@/test-utils/flush';

jest.setTimeout(60000);

const n = require('expo-notifications') as ReturnType<typeof import('@/test-utils/notifications').notificationsMock>;
const flush = makeFlush(20);
const wait = () => act(() => new Promise<void>((done) => setTimeout(done, REVEAL_MS + 100)));

const mount = async () => {
  const view = render(<ThemeProvider><SpeechTab /></ThemeProvider>);
  await flush();
  return view;
};
type View = Awaited<ReturnType<typeof mount>>;
const press = async (view: View, testID: string) => {
  fireEvent.press(view.getByTestId(testID));
  await flush();
};
const send = async (view: View) => {
  await press(view, 'speech-maria-card');
  await press(view, 'speech-chat-card');
  await press(view, 'speech-talk-adult');
  await press(view, 'speech-talk-consent-next');
  fireEvent.changeText(view.getByTestId('maria-input'), 'hola');
  await press(view, 'maria-send');
};

beforeEach(async () => {
  (globalThis as { fetch: unknown }).fetch = jest.fn(async () => ({
    status: 200,
    json: async () => ({
      content: [{ type: 'text', text: JSON.stringify({ say: 'Ay, no\nmi gato come queso\n¿y tú?', fix: null, words: [{ word: 'queso', gloss: 'cheese' }], facts: [], memo: '', ahead: ['uno\ndos', 'x', 'y'] }) }],
      stop_reason: 'end_turn',
      usage: {},
    }),
  }));
  n.__reset();
  resetTapsForTest();
  await getDb().resetPcicCards();
  await getDb().setOnboarding('en', 'es');
  await getDb().setPcicLevel('A1');
  for (const key of ['speech-maria-chat', 'speech-maria-facts', 'speech-maria-alert', 'speech-maria-consent', 'speech-talk-memory', 'speech-talk-state']) await saveResumeValue(getDb(), key, null);
});

it('one bubble per line, one after the other, and all at once on the way back', async () => {
  const view = await mount();
  await send(view);
  // the opener and the first line
  expect(view.getAllByTestId('maria-bubble-ai')).toHaveLength(2);
  expect(view.getByTestId('maria-writing')).toBeTruthy();
  await wait();
  expect(view.getAllByTestId('maria-bubble-ai')).toHaveLength(3);
  expect(view.getByTestId('maria-word-queso')).toBeTruthy();
  await wait();
  expect(view.getAllByTestId('maria-bubble-ai')).toHaveLength(4);
  expect(view.queryByTestId('maria-writing')).toBeNull();
  expect((n.__scheduled.get('maria-1') as { content: { body: string } }).content.body).toBe('uno dos');
  view.unmount();
  const again = await mount();
  await press(again, 'speech-maria-card');
  await press(again, 'speech-chat-card');
  expect(again.getAllByTestId('maria-bubble-ai')).toHaveLength(4);
  expect(again.queryByTestId('maria-writing')).toBeNull();
});

it('leaving the screen clears the timer', async () => {
  const set = jest.spyOn(globalThis, 'setTimeout');
  const clear = jest.spyOn(globalThis, 'clearTimeout');
  const view = await mount();
  await send(view);
  const timer = set.mock.results[set.mock.calls.findIndex((c) => c[1] === REVEAL_MS)]?.value;
  expect(timer).toBeDefined();
  await press(view, 'maria-back');
  expect(clear).toHaveBeenCalledWith(timer);
  set.mockRestore();
  clear.mockRestore();
});
