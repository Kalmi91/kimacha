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

import { act, fireEvent, render, waitFor } from '@testing-library/react-native';
import { Alert, BackHandler, Pressable, StyleSheet, TextInput } from 'react-native';

import MariaRows from '@/components/settings/MariaRows';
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
const mountRows = async () => {
  const view = render(<ThemeProvider><MariaRows Row={Pressable} /></ThemeProvider>);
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
  await press(view, 'speech-chat-card');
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
  await press(view, 'speech-chat-card');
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
  await press(again, 'speech-chat-card');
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

it('her card is the first on the list, above the levels and the stories', async () => {
  const view = await mount();
  const order = JSON.stringify(view.toJSON());
  expect(order.indexOf('speech-maria-card')).toBeGreaterThan(-1);
  expect(order.indexOf('speech-maria-card')).toBeLessThan(order.indexOf('speech-levels'));
  expect(view.getByTestId('speech-maria-icon')).toBeTruthy();
});

it('her card opens her page: chat and call (beta); Back comes back to the page, then to the list', async () => {
  const back = jest.spyOn(BackHandler, 'addEventListener');
  const view = await mount();
  await press(view, 'speech-maria-card');
  expect(view.getByTestId('speech-talk-card-beta')).toBeTruthy();
  await press(view, 'speech-talk-card');
  expect(view.queryByTestId('maria-home')).toBeNull();
  await act(async () => { back.mock.calls.at(-1)?.[1](); });
  expect(view.getByTestId('maria-home')).toBeTruthy();
  await press(view, 'maria-home-back');
  expect(view.getByTestId('speech-levels')).toBeTruthy();
});

it('asks once more when the answer is too hard, and keeps the easier one', async () => {
  const view = await mount();
  await accept(view);
  fetchMock.mockImplementationOnce(async () => answer({ say: 'Uno. Dos. Tres. ¿Cuatro?' })).mockImplementationOnce(async () => answer({ say: '¿Sí?' }));
  await typeAndSend(view, 'hola');
  expect(fetchMock).toHaveBeenCalledTimes(2);
  expect(view.getByText('¿Sí?')).toBeTruthy();
});

it('refused permission: the chat works, her message is off in Settings, nothing is scheduled', async () => {
  n.__grant(false);
  const view = await mount();
  await accept(view);
  await typeAndSend(view, 'hola');
  expect(view.getAllByTestId('maria-bubble-ai')).toHaveLength(2);
  expect((await loadChat(getDb())).ahead).toEqual([]);
  expect(n.__scheduled.size).toBe(0);
  view.unmount();
  const settings = await mountRows();
  expect(settings.getByTestId('settings-maria-daily').props.accessibilityState.checked).toBe(false);
});

it('one field for the whole chat: sending keeps it, so the keyboard stays open and nothing jumps', async () => {
  const view = await mount();
  await accept(view);
  const field = () => view.UNSAFE_getByProps({ testID: 'maria-input', cardKey: 'maria' });
  const before = field().findByType(TextInput).instance;
  await typeAndSend(view, 'hola');
  expect(view.getAllByTestId('maria-bubble-ai')).toHaveLength(2);
  const input = field().findByType(TextInput);
  expect(input.instance).toBe(before);
  expect(input.props.submitBehavior).toBe('submit');
  expect(StyleSheet.flatten(input.props.style).textAlign).toBe('left');
});

it('no setting stands on the chat; Settings has nothing before the notice, then switches her message and forgets her notes', async () => {
  const none = await mountRows();
  expect(none.queryByTestId('settings-maria-daily')).toBeNull();
  none.unmount();

  const view = await mount();
  await accept(view);
  await typeAndSend(view, 'hola');
  for (const id of ['maria-bell', 'maria-notify', 'maria-forget']) expect(view.queryByTestId(id)).toBeNull();
  view.unmount();
  expect(await loadFacts(getDb())).toEqual(['Tiene un gato']);

  const ask = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
  const rows = await mountRows();
  fireEvent.press(rows.getByTestId('settings-maria-forget'));
  await flush();
  expect(await loadFacts(getDb())).toEqual(['Tiene un gato']);
  ask.mock.calls[0][2]!.find((b) => b.style === 'destructive')!.onPress!();
  await flush();
  expect(rows.getByTestId('settings-maria-forgotten')).toBeTruthy();
  expect(await loadFacts(getDb())).toEqual([]);
  expect((await loadChat(getDb())).memo).toBe('');
  expect(n.__scheduled.size).toBe(14);
  expect([...n.__scheduled.values()].some((x) => (x as { content: { body: string } }).content.body === '¿Comiste queso?')).toBe(false);

  const toggle = async (on: boolean) => {
    await act(async () => rows.UNSAFE_getByProps({ testID: 'settings-maria-daily', accessibilityLabel: t().mariaChat.daily }).props.onValueChange(on));
    await flush();
  };
  await toggle(false);
  expect(n.__scheduled.size).toBe(0);
  expect((await loadChat(getDb())).ahead).toEqual([]);
  await toggle(true);
  expect(n.__scheduled.size).toBe(14);
  ask.mockRestore();
});

it('shows the right form of a wrong word above the field while typing, and keeps its place when there is none', async () => {
  const view = await mount();
  await accept(view);
  const line = () => view.getByTestId('maria-livefix', { includeHiddenElements: true });
  const opacity = () => StyleSheet.flatten(line().props.style).opacity;
  expect(opacity()).toBe(0);
  fireEvent.changeText(view.getByTestId('maria-input'), 'Yo tieno ');
  await waitFor(() => expect(line()).toHaveTextContent('tieno → tengo'), { timeout: 20000 });
  expect(opacity()).toBe(1);
  // put right: the line goes at once, its place stays
  fireEvent.changeText(view.getByTestId('maria-input'), 'Yo tengo ');
  expect(opacity()).toBe(0);
  expect(fetchMock).not.toHaveBeenCalled();
});
