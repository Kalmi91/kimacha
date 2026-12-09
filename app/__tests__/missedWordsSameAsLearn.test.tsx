// "Practice missed words" behaves like the Learn card: the prompt and the revealed answer are read aloud, and the
// result after Check is the same shared box (badge, diff, correct answer + speaker, example), without grade buttons.
jest.mock('@/lib/speech', () => require('@/test-utils/mocks').speechMock());
jest.mock('expo-router', () => ({
  useRouter: () => ({ push: jest.fn(), back: jest.fn() }),
  router: { push: jest.fn() },
}));

import { Children, isValidElement } from 'react';
import { act, fireEvent, render, waitFor, within } from '@testing-library/react-native';

import { pcicItemsForLevel, setPcicTarget, type PcicItem } from '@/data/pcic';
import AnswerFeedbackBox from '@/components/grammar/AnswerFeedbackBox';
import PcicRevealedAnswer from '@/components/learn/PcicRevealedAnswer';
import Colors from '@/constants/Colors';
import { getDb } from '@/lib/database';
import { t } from '@/lib/i18n';
import { speechLang } from '@/lib/languages';
import { MISSED_GAME_ID, resetMissedSeedCache } from '@/lib/missedWords';
import { sm2NewCard } from '@/lib/sm2';
import { speak, speakAuto, speakSequence } from '@/lib/speech';
import { ThemeProvider } from '@/lib/ThemeContext';
import MissedWordsScreen from '../missed-words';

jest.setTimeout(30000);

const mockSpeak = speak as jest.Mock;
const mockSpeakAuto = speakAuto as jest.Mock;
const mockSpeakSequence = speakSequence as jest.Mock;

const plain = (i: PcicItem) => i.kind === 'word' && !!i.es && !!i.en && !/[/(]/.test(i.es) && !/[/(]/.test(i.en);
const withExample = pcicItemsForLevel('A1').find((i) => plain(i) && i.exampleEs)!;
const noExample = pcicItemsForLevel('A1').find((i) => plain(i) && !i.exampleEs)!;

const seed = async (item: PcicItem) => {
  const db = getDb();
  await db.resetGameProgress(MISSED_GAME_ID);
  await db.setGameProgress(MISSED_GAME_ID, '__seeded', 'done');
  await db.setGameProgress(MISSED_GAME_ID, item.id, 'active', { misses: 2, streak: 0 });
};

const open = () => render(<ThemeProvider><MissedWordsScreen /></ThemeProvider>);

const check = async (view: ReturnType<typeof open>, typed: string) => {
  await view.findByTestId('missed-words-card');
  fireEvent.changeText(view.getByTestId('missed-words-input'), typed);
  fireEvent.press(view.getByTestId('missed-words-check'));
  await waitFor(() => expect(view.getByTestId('missed-words-result')).toBeTruthy());
};

describe('missed words read aloud and show the Learn card result', () => {
  beforeEach(async () => {
    setPcicTarget('es');
    await getDb().setOnboarding('en', 'es');
    resetMissedSeedCache();
    mockSpeak.mockClear();
    mockSpeakAuto.mockClear();
    mockSpeakSequence.mockClear();
  });

  it('a. the card prompt is read once in the source language', async () => {
    await seed(withExample);
    const view = open();
    await view.findByTestId('missed-words-card');
    await waitFor(() => expect(mockSpeakAuto).toHaveBeenCalledTimes(1));
    expect(mockSpeakAuto).toHaveBeenCalledWith(withExample.en, speechLang('en'));
  });

  it('b. a wrong answer reads the word then the example in the target language', async () => {
    await seed(withExample);
    const view = open();
    await check(view, 'zzzzzz');
    expect(mockSpeakSequence).toHaveBeenCalledWith([
      { text: withExample.es, locale: speechLang('es') },
      { text: withExample.exampleEs, locale: speechLang('es') },
    ]);
  });

  it('b2. a wrong answer on a word without an example reads only the word', async () => {
    await seed(noExample);
    const view = open();
    await check(view, 'zzzzzz');
    expect(mockSpeak).toHaveBeenCalledWith(noExample.es, speechLang('es'));
    expect(mockSpeakSequence).not.toHaveBeenCalled();
  });

  it('c. a wrong answer shows the Not quite badge, diff, correct answer with speaker and example', async () => {
    await seed(withExample);
    const view = open();
    await check(view, 'zzzzzz');
    const box = within(view.getByTestId('missed-words-result'));
    expect(box.getByText(t().games.wrongFeedback)).toBeTruthy();
    expect(box.getByTestId('pcic-diff-line')).toBeTruthy();
    expect(box.getByTestId('pcic-correct-answer')).toBeTruthy();
    expect(box.getByTestId('pcic-example').props.children).toBe(withExample.exampleEs);
    mockSpeak.mockClear();
    fireEvent.press(box.getByTestId('pcic-correct-speak'));
    expect(mockSpeak).toHaveBeenCalledWith(withExample.es, speechLang('es'));
  });

  it('d. a right answer shows the Correct badge and is read too', async () => {
    await seed(withExample);
    const view = open();
    await check(view, withExample.es);
    expect(within(view.getByTestId('missed-words-result')).getByText(t().games.correctFeedback)).toBeTruthy();
    expect(mockSpeakSequence).toHaveBeenCalledTimes(1);
  });

  it('e. a speaker button next to the prompt reads the prompt', async () => {
    await seed(withExample);
    const view = open();
    await view.findByTestId('missed-words-card');
    mockSpeak.mockClear();
    fireEvent.press(view.getByTestId('missed-words-prompt-speak'));
    expect(mockSpeak).toHaveBeenCalledWith(withExample.en, speechLang('en'));
  });

  it('f. the result and the Learn card revealed block render the same shared box content', async () => {
    await seed(withExample);
    const view = open();
    await check(view, 'zzzzzz');
    const missedBox = view.UNSAFE_getByType(AnswerFeedbackBox);
    const learn = render(
      <ThemeProvider>
        <PcicRevealedAnswer
          colors={Colors.light}
          s={t()}
          typedAnswer="zzzzzz"
          grade={{ match: 'wrong', best: withExample.es!, accentOnly: false } as never}
          nextGrade="again"
          current={sm2NewCard(withExample.id)}
          currentItem={withExample}
          today="2026-10-01"
          target="es"
          onGrade={jest.fn()}
        />
      </ThemeProvider>,
    );
    const learnBox = learn.UNSAFE_getByType(AnswerFeedbackBox);
    const shared = (box: typeof missedBox) => Children.toArray(box.props.children).find((c) => isValidElement(c)) as { type: unknown };
    expect(typeof shared(missedBox).type).toBe('function');
    expect(shared(missedBox).type).toBe(shared(learnBox).type);
    await act(async () => {});
  });

  it('g. another round reads the first prompt again, also when it is the same word', async () => {
    await seed(withExample);
    const view = open();
    await check(view, withExample.es!);
    fireEvent.press(view.getByTestId('missed-words-next'));
    await view.findByTestId('missed-words-again');
    mockSpeakAuto.mockClear();
    fireEvent.press(view.getByTestId('missed-words-again'));
    await view.findByTestId('missed-words-card');
    await waitFor(() => expect(mockSpeakAuto).toHaveBeenCalledWith(withExample.en, speechLang('en')));
  });

  it('h. nothing is spoken when the screen is left while the check is still awaiting', async () => {
    await seed(withExample);
    const missed = require('@/lib/missedWords');
    let release: (v: null) => void = () => {};
    const spy = jest.spyOn(missed, 'recordWordAnswer').mockImplementation(() => new Promise((r) => { release = r; }));
    const view = open();
    await view.findByTestId('missed-words-card');
    fireEvent.changeText(view.getByTestId('missed-words-input'), 'zzzzzz');
    fireEvent.press(view.getByTestId('missed-words-check'));
    view.unmount();
    mockSpeak.mockClear();
    mockSpeakSequence.mockClear();
    await act(async () => { release(null); });
    spy.mockRestore();
    expect(mockSpeak).not.toHaveBeenCalled();
    expect(mockSpeakSequence).not.toHaveBeenCalled();
  });
});
