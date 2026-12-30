// The Stats tab's level card (components/stats/LevelCard.tsx, lib/progressLevel.ts): the current
// level A1-C1 and the progress toward the next one, in the UI language (EN / ES), with accessibility labels.
// Mock pattern: statsBrutal.test.tsx.


import { fireEvent, render } from '@testing-library/react-native';

import { getDb } from '@/lib/database';
import { setLanguage } from '@/lib/i18n';
import type { ProgressLevel } from '@/lib/progressLevel';
import { ThemeProvider } from '@/lib/ThemeContext';
import LevelCard from '../stats/LevelCard';
import { makeFlush } from '@/test-utils/flush';

jest.setTimeout(30000);

const flush = makeFlush(6);
const onExam = jest.fn();

const renderCard = async (progress: ProgressLevel) => {
  const view = render(
    <ThemeProvider>
      <LevelCard progress={progress} onExam={onExam} />
    </ThemeProvider>,
  );
  await flush();
  return view;
};

const A2_TO_B1: ProgressLevel = {
  level: 'A2',
  next: { level: 'B1', wordsKnown: 120, wordsTotal: 300, wordsNeeded: 240, grammarDone: 14, grammarNeeded: 12, grammarTotal: 15 },
};

describe('LevelCard', () => {
  beforeEach(async () => {
    setLanguage('en');
    await getDb().setGrammarPalette('classic');
  });
  afterEach(() => setLanguage('en'));

  it('names the next level and its three conditions; the test button opens its exam', async () => {
    const view = await renderCard(A2_TO_B1);
    expect(view.getByText('A2')).toBeTruthy();
    expect(view.getByText('Next level: B1')).toBeTruthy();
    expect(view.getByLabelText('80% of the words: 120 / 240')).toBeTruthy();
    // more than needed is not shown, it is simply done
    expect(view.getByLabelText('80% of the grammar: done')).toBeTruthy();
    expect(view.getByText('12 / 12')).toBeTruthy();
    expect(view.getByText('Test passed')).toBeTruthy();
    fireEvent.press(view.getByTestId('level-card-exam'));
    expect(onExam).toHaveBeenCalledWith('B1');
    view.unmount();
  });

  it('a passed exam is ticked and has no button', async () => {
    const view = await renderCard({ ...A2_TO_B1, next: { ...A2_TO_B1.next!, examPassed: true } });
    expect(view.getByLabelText('Test passed: done')).toBeTruthy();
    expect(view.queryByTestId('level-card-exam')).toBeNull();
    view.unmount();
  });

  it('not even A1 cleared: badge 0; the started words are named', async () => {
    const view = await renderCard({ level: null, next: { level: 'A1', wordsKnown: 0, wordsMet: 10, wordsTotal: 100, wordsNeeded: 80, grammarDone: 0, grammarNeeded: 8, grammarTotal: 10 } });
    expect(view.getByText('0')).toBeTruthy();
    expect(view.getByText('Next level: A1')).toBeTruthy();
    expect(view.getByText('80% of the words · 10 started')).toBeTruthy();
    view.unmount();
  });

  it('C1 is the ceiling: a closing line and no conditions', async () => {
    const view = await renderCard({ level: 'C1', next: null });
    expect(view.getByText('You have cleared the top level.')).toBeTruthy();
    expect(view.queryByTestId('level-card-exam')).toBeNull();
    expect(view.queryByTestId('level-card-words')).toBeNull();
    view.unmount();
  });

  it('speaks Hungarian, on a boxed look too', async () => {
    setLanguage('hu');
    await getDb().setGrammarPalette('brand');
    const view = await renderCard(A2_TO_B1);
    expect(view.getByText('Következő szint: B1')).toBeTruthy();
    expect(view.getByText('Nyelvtan 80%-a')).toBeTruthy();
    view.unmount();
  });
});
