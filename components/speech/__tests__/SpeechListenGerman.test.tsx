// The five German listening stories on the Speak tab. The player module is a stub (nothing plays).

jest.mock('@/lib/speech', () => ({ ...require('@/test-utils/mocks').speechMock(), stop: jest.fn() }));
jest.mock('expo-router', () => {
  const React = require('react');
  return { useFocusEffect: (cb: () => void | (() => void)) => React.useEffect(() => cb(), []) };
});
jest.mock('@/lib/buildFlavor', () => ({ IS_PLAY_BUILD: false, FEEDBACK_URL: 'https://example.test/feedback' }));

const mockPlayer = {
  play: jest.fn(),
  pause: jest.fn(),
  seekTo: jest.fn(() => Promise.resolve()),
  setPlaybackRate: jest.fn(),
  remove: jest.fn(),
  shouldCorrectPitch: false,
  addListener: jest.fn(() => ({ remove: jest.fn() })),
};
const mockMakePlayer = jest.fn((_id: string) => mockPlayer);
jest.mock('@/lib/listeningPlayer', () => ({ makeListeningPlayer: (id: string) => mockMakePlayer(id) }));

import { fireEvent, render } from '@testing-library/react-native';
import { BackHandler } from 'react-native';

import SpeechTab from '@/components/speech/SpeechTab';
import { getDb } from '@/lib/database';
import { setLanguage } from '@/lib/i18n';
import { saveResumeValue } from '@/lib/resumeStore';
import { LISTENING_PROGRESS_KEY, listeningItems, quizKeyFor } from '@/lib/speech/listening';
import { ThemeProvider } from '@/lib/ThemeContext';
import { makeFlush } from '@/test-utils/flush';

jest.setTimeout(60000);

const flush = makeFlush(20);
const STORIES = listeningItems('de');

const mount = async () => {
  const view = render(
    <ThemeProvider>
      <SpeechTab />
    </ThemeProvider>,
  );
  await flush();
  return view;
};
const press = async (view: Awaited<ReturnType<typeof mount>>, testID: string) => {
  fireEvent.press(view.getByTestId(testID));
  await flush();
};

beforeEach(async () => {
  jest.spyOn(BackHandler, 'addEventListener').mockImplementation(() => ({ remove: jest.fn() }));
  mockMakePlayer.mockClear();
  mockPlayer.play.mockClear();
  setLanguage('hu');
  await getDb().setOnboarding('hu', 'de');
  await getDb().resetGameProgress(LISTENING_PROGRESS_KEY);
  for (const item of STORIES) await saveResumeValue(getDb(), quizKeyFor(item), null);
});
afterEach(() => {
  setLanguage('en');
  (BackHandler.addEventListener as jest.Mock).mockRestore();
});

describe('Speak tab: German listening stories', () => {
  it('a German learner sees a card for each of the five stories', async () => {
    const view = await mount();
    for (const item of STORIES) expect(view.getByTestId(`speech-listen-card-${item.id}`)).toBeTruthy();
    view.unmount();
  });

  it.each(STORIES.map((d) => [d.id, d] as const))('%s: its own recording plays, ten right answers give the full score and the explained phrase', async (id, item) => {
    const view = await mount();
    await press(view, `speech-listen-card-${id}`);
    await press(view, 'speech-listen-play');
    expect(mockMakePlayer).toHaveBeenCalledWith(id);
    expect(mockPlayer.play).toHaveBeenCalledTimes(1);
    const questions = item.questions!;
    for (let q = 0; q < questions.length; q += 1) await press(view, `speech-listen-q-${q}-opt-${questions[q].answer}`);
    const noted = questions.findIndex((q) => q.note);
    expect(view.queryByTestId(`speech-listen-q-${noted}-note`)).toBeNull();
    await press(view, 'speech-listen-quiz-check');
    expect(view.getByTestId(`speech-listen-q-${noted}-note`).props.children).toBe(questions[noted].note!.hu);
    expect(view.getByTestId('speech-listen-quiz-result')).toBeTruthy();
    expect((await getDb().getGameProgress(LISTENING_PROGRESS_KEY)).find((r) => r.itemId === id)?.state).toBe('done');
    view.unmount();
  });
});
