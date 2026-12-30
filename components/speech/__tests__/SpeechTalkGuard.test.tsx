// The AI conversation through the real screen: a "repeat" that was not one gets no praise, and a too hard line is rewritten before
// it is spoken. A fake `fetch` gives María's answers; the material is one invented word.

jest.mock('@/lib/speech', () => ({ ...require('@/test-utils/mocks').speechMock(), stop: jest.fn() }));
jest.mock('expo-router', () => require('@/test-utils/mocks').focusEffectRouterMock());
jest.mock('@/lib/buildFlavor', () => ({ IS_PLAY_BUILD: false, FEEDBACK_URL: 'https://example.test/feedback' }));
jest.mock('@/lib/speech/talk/config', () => ({
  ...jest.requireActual('@/lib/speech/talk/config'),
  talkAvailable: jest.fn(() => true),
  talkKey: () => 'test-key',
}));
jest.mock('@/lib/speech/talk/focus', () => ({
  loadTalkMaterial: async () => ({
    sure: [{ kind: 'sure', id: 'x', text: 'cinco', gloss: 'five' }], due: [], hard: [], mistakes: [], grammar: [], tenses: [], level: 'A1',
  }),
}));

import { fireEvent, render } from '@testing-library/react-native';

import SpeechTab from '@/components/speech/SpeechTab';
import { getDb } from '@/lib/database';
import { saveResumeValue } from '@/lib/resumeStore';
import { speak } from '@/lib/speech';
import { saveConsent } from '@/lib/speech/talk/store';
import { ThemeProvider } from '@/lib/ThemeContext';
import { makeFlush } from '@/test-utils/flush';

jest.setTimeout(60000);

const flush = makeFlush(20);
const okResp = (say: string, verdict = 'info') => ({
  status: 200,
  json: async () => ({ content: [{ type: 'text', text: JSON.stringify({ say, verdict, done: false, newWords: [] }) }], stop_reason: 'end_turn', usage: { input_tokens: 1, output_tokens: 1 } }),
});
let fetchMock: jest.Mock;

const press = async (view: ReturnType<typeof render>, id: string) => {
  fireEvent.press(view.getByTestId(id));
  await flush();
};
const start = async () => {
  const view = render(<ThemeProvider><SpeechTab /></ThemeProvider>);
  await flush();
  await press(view, 'speech-maria-card');
  await press(view, 'speech-talk-card');
  await press(view, 'speech-talk-go');
  return view;
};
const spoken = () => (speak as jest.Mock).mock.calls.map((c) => c[0]);

beforeEach(async () => {
  fetchMock = jest.fn();
  (globalThis as { fetch: unknown }).fetch = fetchMock;
  (speak as jest.Mock).mockClear();
  await getDb().resetPcicCards();
  await getDb().setOnboarding('en', 'es');
  for (const key of ['speech-talk-state', 'speech-talk-memory', 'speech-talk-log', 'speech-talk-consent', 'speech-talk-prefs']) await saveResumeValue(getDb(), key, null);
  await saveConsent(getDb());
});

it('an unrelated "repeat" judged ok is answered with a new request to repeat, without the green bar', async () => {
  fetchMock.mockResolvedValueOnce(okResp('Cinco. Repite.')).mockResolvedValueOnce(okResp('Bien. Di una frase.', 'ok'));
  const view = await start();
  await press(view, 'speech-talk-type');
  fireEvent.changeText(view.getByTestId('speech-talk-input'), 'me gusta la playa');
  await press(view, 'speech-talk-send');
  const again = 'No te entendí bien. Repite: cinco.';
  expect(view.getByText(again)).toBeTruthy();
  expect(spoken()).toEqual(['Cinco. Repite.', again]);
  expect(view.queryByTestId('speech-talk-bar-ok')).toBeNull();
  expect(fetchMock).toHaveBeenCalledTimes(2);
  view.unmount();
});

it('a five-sentence reply makes exactly two requests and only the short one is spoken', async () => {
  fetchMock.mockResolvedValueOnce(okResp('Hola. Soy María. Hoy hay examen. Cinco. Repite.')).mockResolvedValueOnce(okResp('Cinco. Repite.'));
  const view = await start();
  expect(fetchMock).toHaveBeenCalledTimes(2);
  expect(spoken()).toEqual(['Cinco. Repite.']);
  expect(view.getByText('Cinco. Repite.')).toBeTruthy();
  view.unmount();
});
