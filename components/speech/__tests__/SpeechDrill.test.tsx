// The speech drill from "Mis errores" on the Speak tab (components/speech/SpeechDrill.tsx, lib/speech/errorDrill.ts): the card on the list,
// the loop in typed mode (repeat, own turn, hint + "Repítelo", the answer after two wrong tries), keeping the place, the feedback
// button, and the data file being loaded only when the drill opens (memory rule: nothing at startup or when the tab is shown).

jest.mock('@/lib/speech', () => ({ ...require('@/test-utils/mocks').speechMock(), stop: jest.fn() }));
jest.mock('expo-router', () => require('@/test-utils/mocks').focusEffectRouterMock());
jest.mock('@/lib/buildFlavor', () => ({ IS_PLAY_BUILD: false, FEEDBACK_URL: 'https://example.test/feedback' }));

import fs from 'fs';
import path from 'path';
import { act, fireEvent, render } from '@testing-library/react-native';
import { ExpoSpeechRecognitionModule } from 'expo-speech-recognition';

import SpeechTab from '@/components/speech/SpeechTab';
import { getDb } from '@/lib/database';
import { setLanguage, t } from '@/lib/i18n';
import { pairOf } from '@/lib/languagePair';
import { loadResumeValue, saveResumeValue } from '@/lib/resumeStore';
import { speak, speakSequence } from '@/lib/speech';
import { DRILL_RESUME_KEY, type DrillRun } from '@/lib/speech/errorDrill';
import * as drillData from '@/lib/speech/errorDrillData';
import { SPEECH_ANSWER_KEY, SPEECH_MODE, speechAnswerKey } from '@/lib/speech/stories';
import { ThemeProvider } from '@/lib/ThemeContext';
import { makeFlush } from '@/test-utils/flush';

jest.setTimeout(60000);

const { __emit } = require('expo-speech-recognition') as { __emit: (name: string, payload?: unknown) => void };
const flush = makeFlush(20);
const dx = t().errorDrill;
const drill = drillData.loadErrorDrill();
// every load of the drill data goes through the loader (lib/speech/errorDrillData.ts): its calls are the loads
let loads: jest.SpyInstance;
const first = drill.items[0];
const second = drill.items[1];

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
const typeIt = async (view: View, text: string) => {
  fireEvent.changeText(view.getByTestId('speech-drill-input'), text);
  await press(view, 'speech-drill-check');
};
const openDrill = async (view: View) => press(view, 'speech-drill-card');
const feedbackButton = (view: View) => view.getByLabelText(t().feedback.button);
const savedRun = async () => (await loadResumeValue(getDb(), DRILL_RESUME_KEY)) as (DrillRun & { v: number }) | null;

beforeEach(async () => {
  loads = jest.spyOn(drillData, 'loadErrorDrill');
  (speak as jest.Mock).mockClear();
  (speakSequence as jest.Mock).mockClear();
  (ExpoSpeechRecognitionModule.isRecognitionAvailable as jest.Mock).mockReturnValue(false);
  await getDb().resetPcicCards();
  await getDb().setOnboarding('en', 'es');
  await getDb().setStrictAccents(false);
  for (const key of [SPEECH_MODE, SPEECH_ANSWER_KEY, speechAnswerKey(pairOf('es')), DRILL_RESUME_KEY]) await saveResumeValue(getDb(), key, null);
});
afterEach(() => {
  loads.mockRestore();
  setLanguage('en');
});

describe('Speak tab: the error drill card', () => {
  it('the list shows the new card, and showing the list does not load the drill data', async () => {
    const view = await mount();
    expect(view.getByTestId('speech-drill-card')).toBeTruthy();
    expect(view.getByText(dx.title)).toBeTruthy();
    expect(loads).not.toHaveBeenCalled();
    view.unmount();
  });

  it('opening the card loads the data once and shows the first word, its meaning and the model sentence', async () => {
    const view = await mount();
    await openDrill(view);
    expect(loads).toHaveBeenCalledTimes(1);
    expect(view.getByTestId('speech-drill-word').props.children).toBe(first.word);
    expect(view.getByTestId('speech-drill-meaning').props.children).toBe(first.meaning.en);
    expect(view.getByTestId('speech-drill-model').props.children).toBe(first.answers[0]);
    expect(view.getByTestId('speech-drill-word-listen')).toBeTruthy();
    expect(view.getByTestId('speech-drill-model-listen')).toBeTruthy();
    // the word, then the model sentence, are spoken
    expect(speakSequence).toHaveBeenCalledWith([expect.objectContaining({ text: first.word }), expect.objectContaining({ text: first.answers[0] })]);
    view.unmount();
  });

  it('the feedback button is on the drill screen and the screen has the shared Check button, with no recognizer the typed field', async () => {
    const view = await mount();
    await openDrill(view);
    expect(feedbackButton(view)).toBeTruthy();
    expect(view.getByTestId('speech-drill-input')).toBeTruthy();
    expect(view.getByTestId('speech-drill-check')).toBeTruthy();
    view.unmount();
  });
});

describe('Speak tab: the error drill loop (typed)', () => {
  it('walks two items: repeat, own turn with another listed answer, Bien., Next', async () => {
    const view = await mount();
    await openDrill(view);
    await typeIt(view, first.answers[0]);
    // right repeat: the model is hidden, the own turn is on
    expect(view.queryByTestId('speech-drill-model')).toBeNull();
    expect(view.getByTestId('speech-drill-own')).toBeTruthy();
    await typeIt(view, first.answers[first.answers.length - 1]);
    expect(view.getByTestId('speech-drill-bien').props.children).toBe(dx.right);
    await press(view, 'speech-drill-next');
    expect(view.getByTestId('speech-drill-word').props.children).toBe(second.word);
    expect(view.getByTestId('speech-drill-count').props.children).toEqual(expect.stringContaining('2'));
    await typeIt(view, second.answers[0]);
    await typeIt(view, second.answers[0]);
    expect(view.getByTestId('speech-drill-bien')).toBeTruthy();
    view.unmount();
  });

  it('a wrong repeat marks the missing word and says "Repítelo"; two wrong own tries show the hint, then the answer, and Next moves on', async () => {
    const view = await mount();
    await openDrill(view);
    await typeIt(view, 'saco pan horno');
    expect(view.getAllByTestId('speech-drill-said-wrong').length).toBeGreaterThan(0);
    expect(view.getByTestId('speech-drill-retry').props.children).toBe(dx.retry);
    // still the same step: the model stays
    expect(view.getByTestId('speech-drill-model')).toBeTruthy();
    await typeIt(view, first.answers[0]);
    await typeIt(view, 'no se');
    expect(view.getByTestId('speech-drill-hint').props.children).toBe(first.hint);
    expect(view.getByTestId('speech-drill-retry')).toBeTruthy();
    await typeIt(view, 'tampoco');
    expect(view.getByTestId('speech-drill-answer').props.children).toBe(first.answers[0]);
    expect(view.queryByTestId('speech-drill-bien')).toBeNull();
    await press(view, 'speech-drill-next');
    expect(view.getByTestId('speech-drill-word').props.children).toBe(second.word);
    view.unmount();
  });

  it('typed answers go through the same comparison: accents do not count unless the app setting says so', async () => {
    const view = await mount();
    await openDrill(view);
    await typeIt(view, first.answers[0].toLowerCase().replace(/[.,]/g, ''));
    expect(view.getByTestId('speech-drill-own')).toBeTruthy();
    view.unmount();
  });
});

describe('Speak tab: the error drill keeps its place', () => {
  it('leaving and re-entering continues at the same item and step', async () => {
    const view = await mount();
    await openDrill(view);
    await typeIt(view, first.answers[0]);
    await typeIt(view, first.answers[0]);
    await press(view, 'speech-drill-next');
    expect(view.getByTestId('speech-drill-word').props.children).toBe(second.word);
    expect((await savedRun())?.index).toBe(1);
    await press(view, 'speech-drill-back');
    expect(view.getByTestId('speech-drill-card')).toBeTruthy();
    await openDrill(view);
    expect(view.getByTestId('speech-drill-word').props.children).toBe(second.word);
    expect(view.getByTestId('speech-drill-model')).toBeTruthy();
    view.unmount();
    // and after the app was closed: a new mount reads the saved place
    const again = await mount();
    await openDrill(again);
    expect(again.getByTestId('speech-drill-word').props.children).toBe(second.word);
    again.unmount();
  });

  it('after the last item the drill is done, the saved place is dropped and Again starts over', async () => {
    await saveResumeValue(getDb(), DRILL_RESUME_KEY, { v: 1, id: drill.id, mode: 'type', index: drill.items.length - 1, step: 'own', tries: 0, firstTry: 3, done: false });
    const view = await mount();
    await openDrill(view);
    await typeIt(view, drill.items[drill.items.length - 1].answers[0]);
    await press(view, 'speech-drill-next');
    expect(view.getByTestId('speech-drill-done')).toBeTruthy();
    expect(await savedRun()).toBeNull();
    await press(view, 'speech-drill-again');
    expect(view.getByTestId('speech-drill-word').props.children).toBe(first.word);
    view.unmount();
  });
});

describe('Speak tab: the error drill by voice', () => {
  it('with a recognizer the mic answers; a heard sentence is compared like a typed one', async () => {
    (ExpoSpeechRecognitionModule.isRecognitionAvailable as jest.Mock).mockReturnValue(true);
    const view = await mount();
    await openDrill(view);
    expect(view.getByTestId('speech-drill-mic')).toBeTruthy();
    expect(view.queryByTestId('speech-drill-input')).toBeNull();
    await press(view, 'speech-drill-mic');
    await act(async () => __emit('result', { isFinal: true, results: [{ transcript: first.answers[0], confidence: 1 }] }));
    await flush();
    expect(view.getByTestId('speech-drill-own')).toBeTruthy();
    view.unmount();
  });
});

describe('the drill data is not loaded by the Speak tab or at app start', () => {
  const root = path.resolve(__dirname, '..', '..', '..');
  const walk = (dir: string): string[] =>
    fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
      if (['node_modules', '.git', 'android', 'ios', 'coverage', '__tests__'].includes(e.name)) return [];
      const full = path.join(dir, e.name);
      return e.isDirectory() ? walk(full) : /\.(tsx?|js)$/.test(e.name) ? [full] : [];
    });

  it('only the loader names the data file, and the loader requires it inside a function', () => {
    const named = [...walk(path.join(root, 'app')), ...walk(path.join(root, 'components')), ...walk(path.join(root, 'lib'))].filter((f) =>
      fs.readFileSync(f, 'utf8').includes('error-drill.json'),
    );
    expect(named.map((f) => path.relative(root, f).replace(/\\/g, '/'))).toEqual(['lib/speech/errorDrillData.ts']);
    const src = fs.readFileSync(named[0], 'utf8');
    expect(src).not.toMatch(/^import .*error-drill\.json/m);
    expect(src).toMatch(/require\('@\/data\/speech\/error-drill\.json'\)/);
  });

  it('the Speak tab components do not import the loader at the top level except the drill screen', () => {
    const importers = walk(path.join(root, 'components')).filter((f) => /^import .*errorDrillData/m.test(fs.readFileSync(f, 'utf8')));
    expect(importers.map((f) => path.basename(f))).toEqual(['SpeechDrill.tsx']);
  });
});
