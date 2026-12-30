// The closing call of the AI conversation always goes to the stronger model; the turns follow the chosen one (K16 / D13).

jest.mock('@/lib/speech', () => ({ ...require('@/test-utils/mocks').speechMock(), stop: jest.fn() }));
jest.mock('expo-router', () => require('@/test-utils/mocks').focusEffectRouterMock());
jest.mock('@/lib/buildFlavor', () => ({ IS_PLAY_BUILD: false, FEEDBACK_URL: 'https://example.test/feedback' }));
jest.mock('@/lib/speech/talk/config', () => ({
  ...jest.requireActual('@/lib/speech/talk/config'),
  talkAvailable: jest.fn(() => true),
  talkKey: () => 'test-key',
}));

import { fireEvent, render } from '@testing-library/react-native';

import SpeechTab from '@/components/speech/SpeechTab';
import { getDb } from '@/lib/database';
import { saveResumeValue } from '@/lib/resumeStore';
import { saveConsent } from '@/lib/speech/talk/store';
import { ThemeProvider } from '@/lib/ThemeContext';
import { makeFlush } from '@/test-utils/flush';

jest.setTimeout(60000);

const flush = makeFlush(20);
const reply = { say: 'Hola, ¿cómo te llamas?', verdict: 'info', done: false, newWords: [] };
let bodies: { model: string }[] = [];
const press = async (view: ReturnType<typeof render>, id: string) => {
  fireEvent.press(view.getByTestId(id));
  await flush();
};

beforeEach(async () => {
  bodies = [];
  (globalThis as { fetch: unknown }).fetch = jest.fn(async (_url: string, init: { body: string }) => {
    bodies.push(JSON.parse(init.body));
    return {
      status: 200,
      json: async () => ({ content: [{ type: 'text', text: JSON.stringify(reply) }], stop_reason: 'end_turn', usage: { input_tokens: 1, output_tokens: 1 } }),
    };
  });
  await getDb().resetPcicCards();
  await getDb().setOnboarding('en', 'es');
  for (const key of ['speech-talk-state', 'speech-talk-memory', 'speech-talk-log', 'speech-talk-consent', 'speech-talk-prefs']) await saveResumeValue(getDb(), key, null);
});

const talkAndEnd = async (strong: boolean) => {
  await saveConsent(getDb());
  const view = render(<ThemeProvider><SpeechTab /></ThemeProvider>);
  await flush();
  await press(view, 'speech-maria-card');
  await press(view, 'speech-talk-card');
  if (strong) {
    await press(view, 'speech-talk-settings-open');
    await press(view, 'speech-talk-model-strong');
    await press(view, 'speech-talk-settings-close');
  }
  await press(view, 'speech-talk-go');
  await press(view, 'speech-talk-type');
  fireEvent.changeText(view.getByTestId('speech-talk-input'), 'hola');
  await press(view, 'speech-talk-send');
  await press(view, 'speech-talk-end');
  view.unmount();
};

describe('the model of the closing call', () => {
  it('fast: the turns go to Haiku, the closing call to Sonnet', async () => {
    await talkAndEnd(false);
    expect(bodies.length).toBeGreaterThanOrEqual(3);
    expect(bodies.slice(0, -1).every((b) => b.model === 'claude-haiku-5-5')).toBe(true);
    expect(bodies[bodies.length - 1].model).toBe('claude-sonnet-5-5');
  });

  it('strong: every call goes to Sonnet', async () => {
    await talkAndEnd(true);
    expect(bodies.length).toBeGreaterThanOrEqual(3);
    expect(bodies.every((b) => b.model === 'claude-sonnet-5-5')).toBe(true);
  });
});
