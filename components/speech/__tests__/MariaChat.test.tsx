// The written chat played through on the real screen: notice, opener, a reply with a fix and a word, leaving and coming back,
// the next day's notification text in the thread, offline and Try again. `fetch` and expo-notifications are stand-ins.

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

import SpeechTab from '@/components/speech/SpeechTab';
import { getDb } from '@/lib/database';
import { setLanguage, t } from '@/lib/i18n';
import { saveResumeValue } from '@/lib/resumeStore';
import { OPENERS } from '@/lib/speech/chat/openers';
import { loadChat, loadFacts, sharedChatLines } from '@/lib/speech/chat/store';
import { resetTapsForTest, wantMaria } from '@/lib/speech/chat/tap';
import { ThemeProvider } from '@/lib/ThemeContext';
import { makeFlush } from '@/test-utils/flush';

jest.setTimeout(60000);

const n = require('expo-notifications') as ReturnType<typeof import('@/test-utils/notifications').notificationsMock>;
const flush = makeFlush(20);
const START = new Date(2026, 4, 1, 18, 0).getTime();

const answer = (o: object = {}) => ({
  status: 200,
  json: async () => ({
    content: [{ type: 'text', text: JSON.stringify({ say: 'Yo soy María. ¿Te gusta el queso?', fix: { wrong: 'yo es', right: 'Yo soy', why: 'ser' }, words: [{ word: 'queso', gloss: 'cheese' }], facts: ['Tiene un gato'], memo: 'El queso.', ahead: ['¿Comiste queso?', 'dos', 'tres'], ...o }) }],
    stop_reason: 'end_turn',
    usage: {},
  }),
});
let fetchMock: jest.Mock;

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
const accept = async (view: View) => {
  await press(view, 'speech-maria-card');
  await press(view, 'speech-talk-adult');
  await press(view, 'speech-talk-consent-next');
};
const typeAndSend = async (view: View, text: string) => {
  fireEvent.changeText(view.getByTestId('maria-input'), text);
  await press(view, 'maria-send');
};

beforeEach(async () => {
  jest.useFakeTimers({ now: START, doNotFake: ['nextTick', 'setImmediate', 'setTimeout', 'clearTimeout', 'setInterval', 'clearInterval', 'queueMicrotask'] });
  fetchMock = jest.fn(async () => answer());
  (globalThis as { fetch: unknown }).fetch = fetchMock;
  n.__reset();
  resetTapsForTest();
  await getDb().resetPcicCards();
  await getDb().setOnboarding('en', 'es');
  await getDb().setPcicLevel('A1');
  for (const key of ['speech-maria-chat', 'speech-maria-facts', 'speech-maria-alert', 'speech-maria-consent', 'speech-talk-memory', 'speech-talk-state']) await saveResumeValue(getDb(), key, null);
});
afterEach(() => {
  jest.useRealTimers();
  setLanguage('en');
});

it('notice, opener, a reply, back and again, the next day, offline and Try again', async () => {
  const view = await mount();
  await press(view, 'speech-maria-card');
  expect(view.getByText(t().mariaChat.consent)).toBeTruthy();
  expect(n.scheduleNotificationAsync).not.toHaveBeenCalled();
  await press(view, 'speech-talk-adult');
  await press(view, 'speech-talk-consent-next');
  expect(view.getByText(OPENERS.A1[0])).toBeTruthy();
  expect(fetchMock).not.toHaveBeenCalled();
  expect(n.__scheduled.size).toBe(14);

  await typeAndSend(view, 'yo es Ana');
  expect(view.getByTestId('maria-fix')).toBeTruthy();
  await act(async () => view.getByTestId('maria-word-queso').props.onPress());
  expect(view.getByTestId('maria-gloss-queso')).toBeTruthy();
  expect(n.requestPermissionsAsync).toHaveBeenCalledTimes(1);
  expect(view.queryByTestId('maria-permission')).toBeNull();
  expect(await loadFacts(getDb())).toEqual(['Tiene un gato']);
  expect((n.__scheduled.get('maria-1') as { content: { body: string } }).content.body).toBe('¿Comiste queso?');
  expect(await sharedChatLines(getDb())).toEqual(['Facts about the learner: Tiene un gato.', 'Memo of the written chat: El queso.']);
  const body = JSON.parse(fetchMock.mock.calls[0][1].body);
  expect([body.max_tokens, body.messages.at(-1)]).toEqual([600, { role: 'user', content: 'yo es Ana' }]);

  await press(view, 'maria-back');
  view.unmount();
  const again = await mount();
  await press(again, 'speech-maria-card');
  expect(again.getByText('yo es Ana')).toBeTruthy();
  expect(again.getAllByTestId('maria-bubble-ai')).toHaveLength(2);
  again.unmount();

  jest.setSystemTime(new Date(2026, 4, 2, 11, 0));
  const next = await mount();
  expect(next.getByTestId('speech-maria-line').props.children).toBe('¿Comiste queso?');
  await act(async () => wantMaria());
  await flush();
  expect(next.getByText('¿Comiste queso?')).toBeTruthy();
  expect(n.__scheduled.size).toBe(14);

  fetchMock.mockImplementationOnce(async () => {
    throw new Error('offline');
  });
  await typeAndSend(next, 'sí');
  expect(next.getByTestId('maria-error').props.children).toBe(t().speechTalk.errOffline);
  expect(next.getByText('sí')).toBeTruthy();
  await press(next, 'maria-retry');
  expect(next.queryByTestId('maria-retry')).toBeNull();
  expect(next.getAllByTestId('maria-bubble-ai')).toHaveLength(4);
});

it('asks once more when the answer is too hard, and keeps the easier one', async () => {
  const view = await mount();
  await accept(view);
  fetchMock.mockImplementationOnce(async () => answer({ say: 'Uno. Dos. Tres. ¿Cuatro?' })).mockImplementationOnce(async () => answer({ say: '¿Sí?' }));
  await typeAndSend(view, 'hola');
  expect(fetchMock).toHaveBeenCalledTimes(2);
  expect(view.getByText('¿Sí?')).toBeTruthy();
});

it('refused permission: the chat works, the bell is off, nothing is scheduled', async () => {
  n.__grant(false);
  const view = await mount();
  await accept(view);
  await typeAndSend(view, 'hola');
  expect(view.getByTestId('maria-bell-icon').props.children).toBe('🔕');
  expect(view.getAllByTestId('maria-bubble-ai')).toHaveLength(2);
  expect((await loadChat(getDb())).ahead).toEqual([]);
  expect(n.__scheduled.size).toBe(0);
});

it('the bell switches off, and her notes can be forgotten after a confirm', async () => {
  const view = await mount();
  await accept(view);
  await typeAndSend(view, 'hola');
  await press(view, 'maria-bell');
  await press(view, 'maria-forget');
  await press(view, 'maria-forget-yes');
  expect(await loadFacts(getDb())).toEqual([]);
  expect((await loadChat(getDb())).memo).toBe('');
  await press(view, 'maria-bell');
  await press(view, 'maria-notify');
  expect(n.__scheduled.size).toBe(0);
  expect(view.getByTestId('maria-bell-icon').props.children).toBe('🔕');
});
