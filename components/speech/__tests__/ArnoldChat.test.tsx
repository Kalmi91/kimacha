// Arnold on the real screen: his card, his own notice, a talk that moves his story, and his life on the next day. María's chat
// stays as it was. `fetch` and expo-notifications are stand-ins.

jest.mock('@/lib/speech', () => ({ ...require('@/test-utils/mocks').speechMock(), stop: jest.fn() }));
jest.mock('expo-router', () => require('@/test-utils/mocks').focusEffectRouterMock());
jest.mock('@/lib/buildFlavor', () => ({ IS_PLAY_BUILD: false, FEEDBACK_URL: 'https://example.test/feedback' }));
jest.mock('@/lib/speech/talk/config', () => ({
  ...jest.requireActual('@/lib/speech/talk/config'),
  talkAvailable: jest.fn(() => true),
  talkKey: () => 'test-key',
}));
jest.mock('expo-notifications', () => require('@/test-utils/notifications').notificationsMock());

import { fireEvent, render } from '@testing-library/react-native';
import { Alert, Pressable } from 'react-native';

import MariaRows from '@/components/settings/MariaRows';
import SpeechTab from '@/components/speech/SpeechTab';
import { getDb } from '@/lib/database';
import { t } from '@/lib/i18n';
import { saveResumeValue } from '@/lib/resumeStore';
import { ARNOLD_OPENERS } from '@/lib/speech/chat/arnold/openers';
import { loadChat, loadFacts } from '@/lib/speech/chat/store';
import { TALK_MODELS } from '@/lib/speech/talk/config';
import { ThemeProvider } from '@/lib/ThemeContext';
import { makeFlush } from '@/test-utils/flush';

jest.setTimeout(60000);

const n = require('expo-notifications') as ReturnType<typeof import('@/test-utils/notifications').notificationsMock>;
const flush = makeFlush(20);
const at = (day: number, hour = 18) => new Date(2026, 4, day, hour, 0);

const answer = (o: object = {}) => ({
  status: 200,
  json: async () => ({
    content: [{ type: 'text', text: JSON.stringify({ say: 'mmm, no sé', fix: null, words: [], facts: ['Tiene un perro'], memo: 'El perro.', ahead: ['uno', 'dos', 'tres'], signals: ['asked'], tell: false, told: true, choice: '', advice: '', ...o }) }],
    stop_reason: 'end_turn',
    usage: {},
  }),
});
let fetchMock: jest.Mock;
const body = (i: number) => JSON.parse(fetchMock.mock.calls[i][1].body);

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
  await press(view, 'speech-arnold-card');
  await press(view, 'speech-talk-adult');
  await press(view, 'speech-talk-consent-next');
};
const typeAndSend = async (view: View, text: string) => {
  fireEvent.changeText(view.getByTestId('maria-input'), text);
  await press(view, 'maria-send');
};

beforeEach(async () => {
  jest.useFakeTimers({ now: at(1), doNotFake: ['nextTick', 'setImmediate', 'setTimeout', 'clearTimeout', 'setInterval', 'clearInterval', 'queueMicrotask'] });
  fetchMock = jest.fn(async () => answer());
  (globalThis as { fetch: unknown }).fetch = fetchMock;
  n.__reset();
  await getDb().resetPcicCards();
  await getDb().setOnboarding('en', 'es');
  await getDb().setPcicLevel('A2');
  for (const who of ['maria', 'arnold']) for (const what of ['chat', 'facts', 'consent']) await saveResumeValue(getDb(), `speech-${who}-${what}`, null);
});
afterEach(() => jest.useRealTimers());

it('his card opens his own notice, then his chat: no call, no notification, nothing in María\'s thread', async () => {
  const view = await mount();
  await press(view, 'speech-arnold-card');
  expect(view.getByText(t().arnoldChat.consent)).toBeTruthy();
  await press(view, 'speech-talk-adult');
  await press(view, 'speech-talk-consent-next');
  expect(view.getByText(ARNOLD_OPENERS.A2[0])).toBeTruthy();
  expect(view.queryByTestId('maria-talk')).toBeNull();
  await typeAndSend(view, 'hola');
  expect(view.getByText('mmm, no sé')).toBeTruthy();
  expect(body(0).model).toBe(TALK_MODELS.strong);
  expect(body(0).system[0].text).toContain('You are Arnold');
  expect(body(0).system[1].text).toContain('Story now: getting to know each other.');
  expect(n.requestPermissionsAsync).not.toHaveBeenCalled();
  expect(n.__scheduled.size).toBe(0);
  expect([await loadFacts(getDb(), 'arnold'), await loadFacts(getDb())]).toEqual([['Tiene un perro'], []]);
  expect((await loadChat(getDb())).turns).toEqual([]);
  await press(view, 'maria-back');
  expect(view.getByTestId('speech-arnold-card')).toBeTruthy();
});

it('the next day he has news of his own, and the advice decides the day after', async () => {
  let view = await mount();
  await accept(view);
  await typeAndSend(view, 'hola');
  view.unmount();

  jest.setSystemTime(at(2));
  view = await mount();
  expect(view.getByTestId('speech-arnold-line').props.children).toBe('uno');
  await press(view, 'speech-arnold-card');
  expect(view.getByText('hoy no quería entrenar...')).toBeTruthy();
  fetchMock.mockImplementationOnce(async () => answer({ choice: 'rest', advice: 'descansa una semana' }));
  await typeAndSend(view, 'descansa una semana');
  expect(body(1).system[1].text).toContain('Question for the friend: Should he rest');
  view.unmount();

  jest.setSystemTime(at(3));
  view = await mount();
  await press(view, 'speech-arnold-card');
  await typeAndSend(view, 'como estas');
  expect(body(2).system[1].text).toContain('He rests now, as the friend said');
  expect(body(2).system[1].text).toContain('Advice this friend gave him: descansa una semana.');
});

it('a longer answer is fine when he was asked to tell something, and is asked again when he was not', async () => {
  const long = Array.from({ length: 3 }, () => 'uno dos tres cuatro cinco seis siete ocho').join('\n');
  const view = await mount();
  await accept(view);
  fetchMock.mockImplementationOnce(async () => answer({ say: long, tell: true }));
  await typeAndSend(view, 'por qué?');
  expect(fetchMock).toHaveBeenCalledTimes(1);
  fetchMock.mockImplementationOnce(async () => answer({ say: long }));
  await typeAndSend(view, 'hola');
  expect(fetchMock).toHaveBeenCalledTimes(3);
});

it('Settings forgets his notes and his story, also when only he was met', async () => {
  const view = await mount();
  await accept(view);
  await typeAndSend(view, 'hola');
  view.unmount();
  const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => undefined);
  const rows = render(<ThemeProvider><MariaRows Row={Pressable} /></ThemeProvider>);
  await flush();
  expect(rows.queryByTestId('settings-maria-daily')).toBeNull();
  fireEvent.press(rows.getByTestId('settings-maria-forget'));
  (alert.mock.calls[0][2]?.[1] as { onPress: () => void }).onPress();
  await flush();
  expect(await loadFacts(getDb(), 'arnold')).toEqual([]);
  const chat = await loadChat(getDb(), 'arnold');
  expect([chat.memo, chat.story, chat.ahead]).toEqual(['', undefined, []]);
});
