// The input frame of the AI conversation (R3): no typed field on the notice, the start and the end screen; the conversation has none until
// "Type it" opens the one; the start screen has at most 8 tappable elements (buttons by role, the project's accessibilityRole="button").

jest.mock('@/lib/speech', () => ({ ...require('@/test-utils/mocks').speechMock(), stop: jest.fn() }));
jest.mock('expo-router', () => require('@/test-utils/mocks').focusEffectRouterMock());
jest.mock('@/lib/buildFlavor', () => ({ IS_PLAY_BUILD: false, FEEDBACK_URL: 'https://example.test/feedback' }));
jest.mock('@/lib/speech/talk/config', () => ({
  ...jest.requireActual('@/lib/speech/talk/config'),
  talkAvailable: jest.fn(() => true),
  talkKey: () => 'test-key',
}));

import { fireEvent, render } from '@testing-library/react-native';
import { TextInput } from 'react-native';

import SpeechTalkEnd from '@/components/speech/SpeechTalkEnd';
import SpeechTab from '@/components/speech/SpeechTab';
import { getDb } from '@/lib/database';
import { saveResumeValue } from '@/lib/resumeStore';
import { saveConsent } from '@/lib/speech/talk/store';
import { ThemeProvider } from '@/lib/ThemeContext';
import { makeFlush } from '@/test-utils/flush';

jest.setTimeout(60000);

const flush = makeFlush(20);
const reply = { say: 'Hola, ¿cómo te llamas?', verdict: 'info', done: false, newWords: [] };
const inputs = (view: ReturnType<typeof render>) => view.UNSAFE_queryAllByType(TextInput).length;
const buttons = (view: ReturnType<typeof render>) => view.queryAllByRole('button').length;
const press = async (view: ReturnType<typeof render>, id: string) => {
  fireEvent.press(view.getByTestId(id));
  await flush();
};

beforeEach(async () => {
  (globalThis as { fetch: unknown }).fetch = jest.fn(async () => ({
    status: 200,
    json: async () => ({ content: [{ type: 'text', text: JSON.stringify(reply) }], stop_reason: 'end_turn', usage: { input_tokens: 1, output_tokens: 1 } }),
  }));
  await getDb().resetPcicCards();
  await getDb().setOnboarding('en', 'es');
  for (const key of ['speech-talk-state', 'speech-talk-memory', 'speech-talk-log', 'speech-talk-consent', 'speech-talk-prefs']) await saveResumeValue(getDb(), key, null);
});

describe('the input frame of the AI conversation (R3)', () => {
  it('the notice has no typed field', async () => {
    const view = render(<ThemeProvider><SpeechTab /></ThemeProvider>);
    await flush();
    await press(view, 'speech-maria-card');
    await press(view, 'speech-talk-card');
    expect(view.getByTestId('speech-talk-consent')).toBeTruthy();
    expect(inputs(view)).toBe(0);
    view.unmount();
  });

  it('the start screen has no typed field and at most 8 tappable elements', async () => {
    await saveConsent(getDb());
    const view = render(<ThemeProvider><SpeechTab /></ThemeProvider>);
    await flush();
    await press(view, 'speech-maria-card');
    await press(view, 'speech-talk-card');
    expect(view.getByTestId('speech-talk-focus-words')).toBeTruthy();
    expect(inputs(view)).toBe(0);
    expect(buttons(view)).toBeLessThanOrEqual(8);
    view.unmount();
  });

  it('the conversation has no typed field until "Type it", then exactly one', async () => {
    await saveConsent(getDb());
    const view = render(<ThemeProvider><SpeechTab /></ThemeProvider>);
    await flush();
    await press(view, 'speech-maria-card');
    await press(view, 'speech-talk-card');
    await press(view, 'speech-talk-go');
    expect(view.getByTestId('speech-talk-screen')).toBeTruthy();
    expect(inputs(view)).toBe(0);
    await press(view, 'speech-talk-type');
    expect(inputs(view)).toBe(1);
    view.unmount();
  });

  it('the end screen has no typed field', async () => {
    const log = { at: 1, focus: 'mixed' as const, minutes: 1, summary: 'Bien.', errors: [], words: [] };
    const view = render(<ThemeProvider><SpeechTalkEnd target="es" log={log} onBack={() => {}} /></ThemeProvider>);
    await flush();
    expect(inputs(view)).toBe(0);
    view.unmount();
  });
});

describe('settings sheet, past lists and the start screen with both (S3b, S6, S3)', () => {
  it('S3b has no typed field and at most 8 tappable elements', async () => {
    await saveConsent(getDb());
    const view = render(<ThemeProvider><SpeechTab /></ThemeProvider>);
    await flush();
    await press(view, 'speech-maria-card');
    await press(view, 'speech-talk-card');
    await press(view, 'speech-talk-settings-open');
    expect(view.getByTestId('speech-talk-settings')).toBeTruthy();
    expect(inputs(view)).toBe(0);
    expect(buttons(view)).toBeLessThanOrEqual(8);
    view.unmount();
  });

  it('S6 has no typed field', async () => {
    await saveConsent(getDb());
    const view = render(<ThemeProvider><SpeechTab /></ThemeProvider>);
    await flush();
    await press(view, 'speech-maria-card');
    await press(view, 'speech-talk-card');
    await press(view, 'speech-talk-settings-open');
    await press(view, 'speech-talk-logs-open');
    expect(view.getByTestId('speech-talk-logs')).toBeTruthy();
    expect(inputs(view)).toBe(0);
    view.unmount();
  });

  it('S3 with Settings and Past lists still has at most 8 tappable elements', async () => {
    await saveConsent(getDb());
    const view = render(<ThemeProvider><SpeechTab /></ThemeProvider>);
    await flush();
    await press(view, 'speech-maria-card');
    await press(view, 'speech-talk-card');
    expect(view.getByTestId('speech-talk-settings-open')).toBeTruthy();
    expect(view.queryByTestId('speech-talk-logs-open')).toBeNull();
    expect(buttons(view)).toBeLessThanOrEqual(8);
    view.unmount();
  });
});

describe('K16: buttons and links together stay within the budget', () => {
  const tappable = (view: ReturnType<typeof render>) => view.queryAllByRole('button').length + view.queryAllByRole('link').length;

  it('S3 has at most 8 buttons and links together, S3b at most 8', async () => {
    await saveConsent(getDb());
    const view = render(<ThemeProvider><SpeechTab /></ThemeProvider>);
    await flush();
    await press(view, 'speech-maria-card');
    await press(view, 'speech-talk-card');
    expect(tappable(view)).toBeLessThanOrEqual(8);
    await press(view, 'speech-talk-settings-open');
    expect(view.getByTestId('speech-talk-logs-open')).toBeTruthy();
    expect(tappable(view)).toBeLessThanOrEqual(8);
    view.unmount();
  });
});
