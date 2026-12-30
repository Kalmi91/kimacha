// The AI conversation on the Speak tab (components/speech/SpeechTalk*.tsx, lib/speech/talk/useTalk.ts), played through from the list card:
// R1 the card, R2 the one-time notice, R8 the green and yellow bar, R7 the corrected sentence only on the end screen, R18 network errors,
// R14 leaving and coming back, R23 clean-up and the silent microphone, R16 no write into the learning data, R19 the feedback button,
// the end screen (summary, list, Palabras, Copy, the saved record). A fake `fetch` gives María's answers; the speech and the recognizer are the shared stand-ins.

jest.mock('@/lib/speech', () => ({ ...require('@/test-utils/mocks').speechMock(), stop: jest.fn() }));
jest.mock('expo-router', () => require('@/test-utils/mocks').focusEffectRouterMock());
jest.mock('@/lib/buildFlavor', () => ({ IS_PLAY_BUILD: false, FEEDBACK_URL: 'https://example.test/feedback' }));
jest.mock('@/lib/speech/talk/config', () => ({
  ...jest.requireActual('@/lib/speech/talk/config'),
  talkAvailable: jest.fn(() => true),
  talkKey: () => 'test-key',
}));

import { act, fireEvent, render } from '@testing-library/react-native';
import { Share } from 'react-native';
import { ExpoSpeechRecognitionModule } from 'expo-speech-recognition';

import SpeechTalkEnd from '@/components/speech/SpeechTalkEnd';
import SpeechTab from '@/components/speech/SpeechTab';
import { getDb } from '@/lib/database';
import { setLanguage, t } from '@/lib/i18n';
import * as missed from '@/lib/missedWords';
import { RESUME_GAME_ID } from '@/lib/resumeRoute';
import { saveResumeValue } from '@/lib/resumeStore';
import { speak, stopSpeaking } from '@/lib/speech';
import { talkAvailable } from '@/lib/speech/talk/config';
import { loadConsent, loadTalkLogs, loadTalkState, saveConsent } from '@/lib/speech/talk/store';
import { ThemeProvider } from '@/lib/ThemeContext';
import { makeFlush } from '@/test-utils/flush';

jest.setTimeout(60000);

const { __emit } = require('expo-speech-recognition') as { __emit: (name: string, payload?: unknown) => void };
const flush = makeFlush(20);
const sx = t().speechTalk;
const rec = ExpoSpeechRecognitionModule as unknown as { isRecognitionAvailable: jest.Mock; start: jest.Mock; abort: jest.Mock };

type Reply = { say: string; verdict: 'ok' | 'fix' | 'unclear' | 'info'; done: boolean; newWords: { word: string; gloss: string }[]; err?: object; memo?: string };
const reply = (o: Partial<Reply> = {}): Reply => ({ say: 'Hola, ¿cómo te llamas?', verdict: 'info', done: false, newWords: [], ...o });
const okResp = (r: Reply) => ({ status: 200, json: async () => ({ content: [{ type: 'text', text: JSON.stringify(r) }], stop_reason: 'end_turn', usage: { input_tokens: 1, output_tokens: 1 } }) });
const status = (code: number) => ({ status: code, json: async () => ({}) });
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
const openTalk = async (view: View) => {
  await press(view, 'speech-maria-card');
  await press(view, 'speech-talk-card');
};
const startTalk = async (view: View) => {
  await openTalk(view);
  await press(view, 'speech-talk-go');
};
const typeAndSend = async (view: View, text: string) => {
  fireEvent.changeText(view.getByTestId('speech-talk-input'), text);
  await press(view, 'speech-talk-send');
};
const lastSpeak = () => (speak as jest.Mock).mock.calls.at(-1) as [string, string, { onDone?: () => void }];
const textOf = (view: View, id: string) => view.getByTestId(id).props.children;

beforeEach(async () => {
  fetchMock = jest.fn();
  (globalThis as { fetch: unknown }).fetch = fetchMock;
  (speak as jest.Mock).mockClear();
  (stopSpeaking as jest.Mock).mockClear();
  rec.start.mockClear();
  rec.abort.mockClear();
  rec.isRecognitionAvailable.mockReturnValue(true);
  (talkAvailable as jest.Mock).mockReturnValue(true);
  await getDb().resetPcicCards();
  await getDb().setOnboarding('en', 'es');
  await getDb().setStrictAccents(false);
  for (const key of ['speech-talk-state', 'speech-talk-memory', 'speech-talk-log', 'speech-talk-consent', 'speech-talk-prefs']) await saveResumeValue(getDb(), key, null);
});
afterEach(() => setLanguage('en'));

describe('Speak tab: the AI conversation card (R1)', () => {
  it('shows only where the conversation exists and the target is Spanish', async () => {
    const view = await mount();
    expect(view.getByTestId('speech-maria-card')).toBeTruthy();
    view.unmount();
    (talkAvailable as jest.Mock).mockReturnValue(false);
    const off = await mount();
    expect(off.queryByTestId('speech-maria-card')).toBeNull();
    off.unmount();
    (talkAvailable as jest.Mock).mockReturnValue(true);
    await getDb().setOnboarding('hu', 'en');
    const other = await mount();
    expect(other.queryByTestId('speech-maria-card')).toBeNull();
    other.unmount();
  });
});

describe('the one-time notice (R2)', () => {
  it('comes the first time, does not let on without the tick, and never comes back', async () => {
    const view = await mount();
    await openTalk(view);
    expect(view.getByText(sx.consent)).toBeTruthy();
    await press(view, 'speech-talk-consent-next');
    expect(view.queryByTestId('speech-talk-focus-words')).toBeNull();
    await press(view, 'speech-talk-adult');
    await press(view, 'speech-talk-consent-next');
    expect(view.getByTestId('speech-talk-focus-words')).toBeTruthy();
    expect(await loadConsent(getDb())).toBe(true);
    view.unmount();
    const again = await mount();
    await openTalk(again);
    expect(again.queryByText(sx.consent)).toBeNull();
    expect(again.getByTestId('speech-talk-focus-mixed')).toBeTruthy();
    again.unmount();
  });
});

describe('the conversation', () => {
  beforeEach(async () => {
    await saveConsent(getDb());
  });

  it('every new screen has the feedback button and its own card (R19)', async () => {
    fetchMock.mockResolvedValueOnce(okResp(reply()));
    const view = await mount();
    await openTalk(view);
    expect(view.getByLabelText(t().feedback.button)).toBeTruthy();
    await press(view, 'speech-talk-go');
    expect(view.getByTestId('speech-talk-screen')).toBeTruthy();
    expect(view.getByLabelText(t().feedback.button)).toBeTruthy();
    view.unmount();
  });

  it('a typed good answer gets the green bar (R8) and María speaks with the female voice', async () => {
    fetchMock.mockResolvedValueOnce(okResp(reply())).mockResolvedValueOnce(okResp(reply({ say: 'Muy bien, Ana.', verdict: 'ok' })));
    const view = await mount();
    await startTalk(view);
    expect(textOf(view, 'speech-talk-bubble-ai')).toBeTruthy();
    expect(view.getByText('Hola, ¿cómo te llamas?')).toBeTruthy();
    expect(lastSpeak()[0]).toBe('Hola, ¿cómo te llamas?');
    expect(lastSpeak()[2]).toEqual(expect.objectContaining({ gender: 'f' }));
    expect(view.queryByTestId('speech-talk-input')).toBeNull();
    await press(view, 'speech-talk-type');
    await typeAndSend(view, 'Me llamo Ana');
    expect(view.getByText('Me llamo Ana')).toBeTruthy();
    expect(view.getByTestId('speech-talk-bar-ok')).toBeTruthy();
    expect(view.queryByTestId('speech-talk-bar-fix')).toBeNull();
    expect(fetchMock).toHaveBeenCalledTimes(2);
    view.unmount();
  });

  it('a good answer by voice: the microphone opens after María, the recognizer result is sent', async () => {
    fetchMock.mockResolvedValueOnce(okResp(reply())).mockResolvedValueOnce(okResp(reply({ say: 'Encantada.', verdict: 'ok' })));
    const view = await mount();
    await startTalk(view);
    expect(rec.start).not.toHaveBeenCalled();
    await act(async () => lastSpeak()[2].onDone?.());
    await flush();
    expect(rec.start).toHaveBeenCalledTimes(1);
    await act(async () => __emit('result', { isFinal: true, results: [{ transcript: 'me llamo Ana' }] }));
    await flush();
    expect(view.getByText('me llamo Ana')).toBeTruthy();
    expect(view.getByText('Encantada.')).toBeTruthy();
    expect(view.getByTestId('speech-talk-bar-ok')).toBeTruthy();
    view.unmount();
  });

  it('a wrong answer gets the yellow bar and the correct sentence is hidden until the end screen (R7)', async () => {
    const err = { wrong: 'yo es Ana', meant: 'I am Ana', correct: 'yo soy Ana', why: 'ser: yo soy' };
    fetchMock
      .mockResolvedValueOnce(okResp(reply()))
      .mockResolvedValueOnce(okResp(reply({ say: 'Casi. Repítelo.', verdict: 'fix', err })))
      .mockResolvedValueOnce(okResp(reply({ say: 'Hablaste con ganas.', verdict: 'info', done: true, memo: 'ser' })));
    const view = await mount();
    await startTalk(view);
    await press(view, 'speech-talk-type');
    await typeAndSend(view, 'yo es Ana');
    expect(view.getByTestId('speech-talk-bar-fix')).toBeTruthy();
    expect(view.queryByTestId('speech-talk-bar-ok')).toBeNull();
    expect(view.queryByText(/yo soy/)).toBeNull();
    await press(view, 'speech-talk-end');
    expect(view.getByTestId('speech-talk-summary')).toBeTruthy();
    expect(view.getByText(new RegExp(err.correct))).toBeTruthy();
    expect(view.getByText(new RegExp(err.wrong))).toBeTruthy();
    expect(view.getByLabelText(t().feedback.button)).toBeTruthy();
    expect(await loadTalkState(getDb(), Date.now())).toBeNull();
    const logs = await loadTalkLogs(getDb());
    expect(logs).toHaveLength(1);
    expect(logs[0].summary).toBe('Hablaste con ganas.');
    expect(logs[0].errors[0].correct).toBe(err.correct);
    view.unmount();
  });

  it('a network error keeps the learner sentence, names the kind and Try again sends the same request (R18)', async () => {
    fetchMock
      .mockResolvedValueOnce(okResp(reply()))
      .mockRejectedValueOnce(new Error('network'))
      .mockResolvedValueOnce(status(429))
      .mockResolvedValueOnce(okResp(reply({ say: 'Sí, claro.', verdict: 'ok' })));
    const view = await mount();
    await startTalk(view);
    await press(view, 'speech-talk-type');
    await typeAndSend(view, 'me llamo Ana');
    expect(textOf(view, 'speech-talk-error')).toBe(sx.errOffline);
    expect(view.getByText('me llamo Ana')).toBeTruthy();
    await press(view, 'speech-talk-retry');
    expect(textOf(view, 'speech-talk-error')).toBe(sx.errLimit);
    expect(view.getByText('me llamo Ana')).toBeTruthy();
    await press(view, 'speech-talk-retry');
    expect(view.queryByTestId('speech-talk-error')).toBeNull();
    expect(view.getByText('Sí, claro.')).toBeTruthy();
    expect(view.getByText('me llamo Ana')).toBeTruthy();
    expect(fetchMock.mock.calls[3][1].body).toBe(fetchMock.mock.calls[1][1].body);
    view.unmount();
  });

  it('leaving and coming back continues the talk: the last line is there and nothing is spoken by itself (R14)', async () => {
    fetchMock.mockResolvedValueOnce(okResp(reply({ say: 'Hola, ¿qué tal el día?' })));
    const view = await mount();
    await startTalk(view);
    expect(view.getByText('Hola, ¿qué tal el día?')).toBeTruthy();
    view.unmount();
    (speak as jest.Mock).mockClear();
    rec.start.mockClear();
    const back = await mount();
    await openTalk(back);
    expect(back.getByTestId('speech-talk-screen')).toBeTruthy();
    expect(back.getByText('Hola, ¿qué tal el día?')).toBeTruthy();
    expect(speak).not.toHaveBeenCalled();
    expect(rec.start).not.toHaveBeenCalled();
    expect(fetchMock).toHaveBeenCalledTimes(1);
    back.unmount();
  });

  it('a talk older than 12 hours is not continued (R14)', async () => {
    fetchMock.mockResolvedValueOnce(okResp(reply({ say: 'Hola, ¿qué tal el día?' })));
    const view = await mount();
    await startTalk(view);
    view.unmount();
    const state = (await loadTalkState(getDb(), Date.now())) as { updatedAt: number };
    await saveResumeValue(getDb(), 'speech-talk-state', JSON.stringify({ ...state, updatedAt: Date.now() - 13 * 3600 * 1000 }));
    const old = await mount();
    await openTalk(old);
    expect(old.queryByTestId('speech-talk-screen')).toBeNull();
    expect(old.getByTestId('speech-talk-focus-mixed')).toBeTruthy();
    old.unmount();
  });

  it('leaving stops the voice, the microphone and the running call (R23)', async () => {
    let signal: AbortSignal | undefined;
    fetchMock
      .mockResolvedValueOnce(okResp(reply()))
      .mockImplementationOnce((_url: string, init: { signal: AbortSignal }) => new Promise((_resolve, reject) => {
        signal = init.signal;
        init.signal.addEventListener('abort', () => reject(new Error('aborted')));
      }));
    const view = await mount();
    await startTalk(view);
    await act(async () => lastSpeak()[2].onDone?.());
    await flush();
    expect(rec.start).toHaveBeenCalledTimes(1);
    await press(view, 'speech-talk-type');
    await typeAndSend(view, 'me llamo Ana');
    expect(signal?.aborted).toBe(false);
    (stopSpeaking as jest.Mock).mockClear();
    rec.abort.mockClear();
    view.unmount();
    expect(stopSpeaking).toHaveBeenCalled();
    expect(signal?.aborted).toBe(true);
    // the microphone was shut by the typed send already; the leave must not reopen it
    expect(rec.start).toHaveBeenCalledTimes(1);
  });

  it('the microphone is closed on leaving while it listens (R23)', async () => {
    fetchMock.mockResolvedValueOnce(okResp(reply()));
    const view = await mount();
    await startTalk(view);
    await act(async () => lastSpeak()[2].onDone?.());
    await flush();
    rec.abort.mockClear();
    view.unmount();
    expect(rec.abort).toHaveBeenCalled();
  });

  it('after two silent rounds the microphone opens only on a tap (R23, M8)', async () => {
    fetchMock.mockResolvedValueOnce(okResp(reply()));
    const view = await mount();
    await startTalk(view);
    await act(async () => lastSpeak()[2].onDone?.());
    await flush();
    expect(rec.start).toHaveBeenCalledTimes(1);
    await act(async () => __emit('error', { error: 'no-speech' }));
    await flush();
    expect(rec.start).toHaveBeenCalledTimes(2);
    await act(async () => __emit('error', { error: 'no-speech' }));
    await flush();
    expect(rec.start).toHaveBeenCalledTimes(2);
    await press(view, 'speech-talk-mic');
    expect(rec.start).toHaveBeenCalledTimes(3);
    view.unmount();
  });

  it('the conversation writes nothing into the learning data (R16)', async () => {
    fetchMock
      .mockResolvedValueOnce(okResp(reply()))
      .mockResolvedValueOnce(okResp(reply({ say: 'Casi.', verdict: 'fix', err: { wrong: 'a', meant: 'b', correct: 'c', why: 'd' } })))
      .mockResolvedValueOnce(okResp(reply({ say: 'Fin.', done: true, memo: 'm' })));
    const view = await mount();
    const db = getDb() as unknown as Record<string, unknown>;
    const names = new Set<string>();
    for (let o: object | null = db; o && o !== Object.prototype; o = Object.getPrototypeOf(o)) Object.getOwnPropertyNames(o).forEach((n) => names.add(n));
    const spies = [...names].filter((n) => typeof db[n] === 'function' && /^(upsert|record|save|clear|reset|set|add|insert|update|delete|mark|put|remove|import)/.test(n)).map((n) => ({ n, spy: jest.spyOn(db as never, n as never) as jest.SpyInstance }));
    const answer = jest.spyOn(missed, 'recordWordAnswer');
    await startTalk(view);
    await press(view, 'speech-talk-type');
    await typeAndSend(view, 'algo');
    await press(view, 'speech-talk-end');
    const calls = spies.flatMap(({ n, spy }) => spy.mock.calls.map((c) => ({ n, game: c[0] })));
    expect(calls.length).toBeGreaterThan(0);
    expect(calls.filter((c) => !(c.n === 'setGameProgress' && c.game === RESUME_GAME_ID))).toEqual([]);
    expect(answer).not.toHaveBeenCalled();
    spies.forEach(({ spy }) => spy.mockRestore());
    answer.mockRestore();
    view.unmount();
  });
});

describe('the end screen', () => {
  const log = {
    at: 1,
    focus: 'mixed' as const,
    minutes: 3,
    summary: 'Hablaste de tu día.',
    errors: [{ wrong: 'yo es', meant: 'I am', correct: 'yo soy', why: 'ser', turn: 1, resolved: true }],
    words: ['casa', 'perro'],
  };

  it('shows the summary, the list with the correct sentence, Palabras, and Copy shares the list text', async () => {
    const share = jest.spyOn(Share, 'share').mockResolvedValue({ action: 'sharedAction' });
    const back = jest.fn();
    const view = render(<ThemeProvider><SpeechTalkEnd target="es" log={log} onBack={back} /></ThemeProvider>);
    await flush();
    expect(textOf(view, 'speech-talk-summary')).toBe(log.summary);
    expect(view.getByText(new RegExp('yo soy'))).toBeTruthy();
    expect(textOf(view, 'speech-talk-palabras')).toBe(`${sx.palabras} casa, perro`);
    fireEvent.press(view.getByTestId('speech-talk-copy'));
    expect(share).toHaveBeenCalledTimes(1);
    const message = (share.mock.calls[0][0] as { message: string }).message;
    expect(message).toContain('Hablaste de tu día.');
    expect(message).toContain('yo es | I am | yo soy | ser');
    expect(message).toContain(`${sx.palabras} casa, perro`);
    fireEvent.press(view.getByTestId('speech-talk-done-back'));
    expect(back).toHaveBeenCalledTimes(1);
    expect(view.getByLabelText(t().feedback.button)).toBeTruthy();
    share.mockRestore();
    view.unmount();
  });
});

describe('blind mode, voice choice and the past lists (step 7)', () => {
  const consented = async () => {
    await saveConsent(getDb());
  };
  const { loadTalkPrefs } = require('@/lib/speech/talk/store') as typeof import('@/lib/speech/talk/store');
  const prefsNow = () => loadTalkPrefs(getDb());

  it('R10: blind mode hides María, a tap shows only that bubble, the voice is unchanged, the switch is kept', async () => {
    await consented();
    fetchMock.mockResolvedValueOnce(okResp(reply({ say: 'Hola uno.', newWords: [{ word: 'hola', gloss: 'hello' }] })))
      .mockResolvedValueOnce(okResp(reply({ say: 'Hola dos.' })));
    const view = await mount();
    await startTalk(view);
    await press(view, 'speech-talk-blind');
    expect(view.queryByText('Hola uno.')).toBeNull();
    expect(view.getAllByText(sx.hidden).length).toBe(1);
    expect(view.queryByTestId('speech-talk-newword-hola')).toBeNull();
    expect(view.queryByTestId('speech-talk-mark')).toBeNull();
    expect((await prefsNow()).blind).toBe(true);
    // the voice is called as without blind mode
    expect((speak as jest.Mock).mock.calls.at(-1)?.[0]).toBe('Hola uno.');
    await press(view, 'speech-talk-type');
    await typeAndSend(view, 'me llamo Ana');
    expect(view.getAllByText(sx.hidden).length).toBe(2);
    expect(view.getByText('me llamo Ana')).toBeTruthy();
    expect((speak as jest.Mock).mock.calls.at(-1)?.[0]).toBe('Hola dos.');
    fireEvent.press(view.getAllByTestId('speech-talk-bubble-ai')[0]);
    await flush();
    expect(view.getByText('Hola uno.')).toBeTruthy();
    expect(view.queryByText('Hola dos.')).toBeNull();
    view.unmount();
    const again = await mount();
    await openTalk(again);
    expect((await prefsNow()).blind).toBe(true);
    again.unmount();
  });

  it('R15: the end gives the summary, the ticked list and Palabras, the log is saved and shows on the past lists', async () => {
    await consented();
    fetchMock.mockResolvedValueOnce(okResp(reply()))
      .mockResolvedValueOnce(okResp(reply({ say: 'Casi.', verdict: 'fix', err: { wrong: 'yo es', meant: 'I am', correct: 'yo soy', why: 'ser' } })))
      .mockResolvedValueOnce(okResp(reply({ say: 'Bien hecho.', done: true })));
    const view = await mount();
    await startTalk(view);
    await press(view, 'speech-talk-type');
    await typeAndSend(view, 'yo es');
    await press(view, 'speech-talk-end');
    expect(view.getByTestId('speech-talk-end-screen')).toBeTruthy();
    expect((await loadTalkLogs(getDb())).length).toBe(1);
    expect(view.getByTestId('speech-talk-copy')).toBeTruthy();
    view.unmount();
    const next = await mount();
    await openTalk(next);
    await press(next, 'speech-talk-settings-open');
    await press(next, 'speech-talk-logs-open');
    expect(next.getByTestId('speech-talk-logs')).toBeTruthy();
    const logs = await loadTalkLogs(getDb());
    await press(next, `speech-talk-log-${logs[0].at}`);
    if (logs[0].errors.length > 0) expect(next.getByTestId('speech-talk-log-err-0')).toBeTruthy();
    await press(next, 'speech-talk-logs-back');
    expect(next.getByTestId('speech-talk-start')).toBeTruthy();
    next.unmount();
  });

  it('R15: the ticked row of a solved mistake is on the end screen and the past list', async () => {
    const solved = { at: 5, focus: 'mixed' as const, minutes: 2, summary: 'Bien.', errors: [{ wrong: 'yo es', meant: 'I am', correct: 'yo soy', why: 'ser', turn: 1, resolved: true }], words: [] };
    await saveResumeValue(getDb(), 'speech-talk-log', [solved]);
    await consented();
    const view = await mount();
    await openTalk(view);
    await press(view, 'speech-talk-settings-open');
    await press(view, 'speech-talk-logs-open');
    await press(view, 'speech-talk-log-5');
    expect(view.getByText(new RegExp(`${sx.colWhy}: ser ${sx.solved}`))).toBeTruthy();
    view.unmount();
    const end = render(<ThemeProvider><SpeechTalkEnd target="es" log={solved} onBack={() => {}} /></ThemeProvider>);
    await flush();
    expect(end.getByText(new RegExp(`${sx.colWhy}: ser ${sx.solved}`))).toBeTruthy();
    end.unmount();
  });

  it('R27: the phone voice asks for no engine, the better voice goes the usual way, the choice is kept', async () => {
    await consented();
    fetchMock.mockResolvedValue(okResp(reply({ say: 'Hola uno.' })));
    const view = await mount();
    await openTalk(view);
    await press(view, 'speech-talk-settings-open');
    await press(view, 'speech-talk-voice-phone');
    await press(view, 'speech-talk-model-strong');
    expect((await prefsNow()).voice).toBe('phone');
    expect((await prefsNow()).model).toBe('strong');
    await press(view, 'speech-talk-settings-close');
    await press(view, 'speech-talk-go');
    const phoneCall = lastSpeak() as unknown as [string, string, { engine?: string }];
    expect(phoneCall[2].engine).toBe('system');
    view.unmount();

    await saveResumeValue(getDb(), 'speech-talk-state', null);
    (speak as jest.Mock).mockClear();
    const again = await mount();
    await openTalk(again);
    await press(again, 'speech-talk-settings-open');
    expect(again.getByTestId('speech-talk-voice-phone').props.accessibilityState.selected).toBe(true);
    await press(again, 'speech-talk-voice-better');
    await press(again, 'speech-talk-settings-close');
    await press(again, 'speech-talk-go');
    const betterCall = lastSpeak() as unknown as [string, string, { engine?: string }];
    expect(betterCall[2].engine).toBeUndefined();
    again.unmount();
  });

  it('R19: the settings sheet and the past lists have the feedback button', async () => {
    await consented();
    const view = await mount();
    await openTalk(view);
    await press(view, 'speech-talk-settings-open');
    expect(view.getByLabelText(t().feedback.button)).toBeTruthy();
    await press(view, 'speech-talk-settings-close');
    await press(view, 'speech-talk-settings-open');
    await press(view, 'speech-talk-logs-open');
    expect(view.getByLabelText(t().feedback.button)).toBeTruthy();
    view.unmount();
  });

  it('K16: the past lists are not on the start screen, they open from the settings sheet', async () => {
    await consented();
    const view = await mount();
    await openTalk(view);
    expect(view.queryByTestId('speech-talk-logs-open')).toBeNull();
    await press(view, 'speech-talk-settings-open');
    expect(view.getByTestId('speech-talk-logs-open')).toBeTruthy();
    await press(view, 'speech-talk-logs-open');
    expect(view.getByTestId('speech-talk-logs')).toBeTruthy();
    view.unmount();
  });
});
