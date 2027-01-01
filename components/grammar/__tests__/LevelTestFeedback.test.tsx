// FB641: after the check the item's `why` stands under the correct answer in the success colour, right or wrong.

import { fireEvent, render, screen, within } from '@testing-library/react-native';
import { StyleSheet, Text } from 'react-native';

import LevelTestFeedback from '@/components/grammar/LevelTestFeedback';
import Colors from '@/constants/Colors';
import { buildLessonTest, type LessonTestQuestion } from '@/lib/grammar/lessonTest';
import { lessonFor } from '@/lib/grammar/syllabus';
import { ThemeProvider, useTheme } from '@/lib/ThemeContext';

const od01 = (): LessonTestQuestion =>
  buildLessonTest(lessonFor('es', 'pronombres-od')!, { seed: 1, learnedLang: 'es', contentLang: 'en', size: 9999 }).find((q) => q.id === 'od-01')!;

function Probe({ q, ok }: { q: LessonTestQuestion; ok: boolean }) {
  return (
    <>
      <Text testID="theme-name">{useTheme().theme}</Text>
      <LevelTestFeedback q={q} topicTitle="Direct object" ok={ok} given={ok ? undefined : 'La'} onNext={jest.fn()} onRule={jest.fn()} />
    </>
  );
}
const successColor = () => Colors[screen.getByTestId('theme-name').props.children as keyof typeof Colors].successText;
const show = (q: LessonTestQuestion, ok: boolean) =>
  render(
    <ThemeProvider>
      <Probe q={q} ok={ok} />
    </ThemeProvider>
  );

describe('the reason under the correct answer (FB641)', () => {
  it('a right answer shows the why in the success colour', () => {
    const q = od01();
    expect(q.review.why).toBe('El libro is masculine and singular, so lo.');
    show(q, true);
    const why = screen.getByTestId('level-test-feedback-why');
    expect(why).toHaveTextContent('El libro is masculine and singular, so lo.');
    expect(StyleSheet.flatten(why.props.style).color).toBe(successColor());
  });

  it('a wrong answer shows the same why in the success colour, and the texts of the wrong options wait behind the link (FB914)', () => {
    show(od01(), false);
    const why = screen.getByTestId('level-test-feedback-why');
    expect(why).toHaveTextContent('El libro is masculine and singular, so lo.');
    expect(StyleSheet.flatten(why.props.style).color).toBe(successColor());
    expect(screen.queryByTestId('level-test-whynot')).toBeNull();
    fireEvent.press(screen.getByTestId('level-test-whynot-link'));
    expect(screen.getByTestId('level-test-whynot')).toBeTruthy();
  });

  it('a task without a reason of its own shows the chosen option at once, the rest behind the link', () => {
    const q = od01();
    const bareQ = { ...q, review: { ...q.review, why: undefined } };
    const chosen = q.detail!.whyNot!.find((w) => w.option === 'La')!;
    show(bareQ, false);
    expect(screen.getByTestId('level-test-feedback-chosen')).toHaveTextContent(`${chosen.option}: ${chosen.text}`);
    expect(screen.queryByTestId('level-test-whynot')).toBeNull();
  });

  it('a right answer keeps the "Why not the others?" link', () => {
    show(od01(), true);
    expect(screen.getByTestId('level-test-whynot-link')).toBeTruthy();
  });

  it('an item without a why shows nothing extra, right or wrong', () => {
    const q = { ...od01(), review: { ...od01().review, why: undefined } };
    show(q, true);
    expect(screen.queryByTestId('level-test-feedback-why')).toBeNull();
    screen.unmount();
    show(q, false);
    expect(screen.queryByTestId('level-test-feedback-why')).toBeNull();
  });
});

describe('every line of the panel stands in the middle (FB913)', () => {
  it.each([true, false])('answer right: %s', (ok) => {
    show(od01(), ok);
    const lines = within(screen.getByTestId('level-test-feedback-box')).getAllByTestId(/^level-test-feedback-(sentence|question|given|answer|tr|why|badge)$/);
    expect(lines.length).toBeGreaterThan(3);
    for (const l of lines) if (l.props.testID !== 'level-test-feedback-badge') expect(StyleSheet.flatten(l.props.style).textAlign).toBe('center');
  });
});

describe('Accept as correct (FB732)', () => {
  it('a wrong answer with onAccept shows the button above Next, and pressing it calls onAccept', () => {
    const onAccept = jest.fn();
    render(
      <ThemeProvider>
        <LevelTestFeedback q={od01()} topicTitle="Direct object" ok={false} given="La" onNext={jest.fn()} onRule={jest.fn()} onAccept={onAccept} />
      </ThemeProvider>
    );
    fireEvent.press(screen.getByTestId('level-test-accept'));
    expect(onAccept).toHaveBeenCalledTimes(1);
  });
  it('a right answer, or a screen without onAccept, has no such button', () => {
    const { unmount } = render(
      <ThemeProvider>
        <LevelTestFeedback q={od01()} topicTitle="Direct object" ok onNext={jest.fn()} onRule={jest.fn()} onAccept={jest.fn()} />
      </ThemeProvider>
    );
    expect(screen.queryByTestId('level-test-accept')).toBeNull();
    unmount();
    show(od01(), false);
    expect(screen.queryByTestId('level-test-accept')).toBeNull();
  });
});

describe('the wrong choice view scrolls (E151)', () => {
  it('keeps the long "why not" list in a scroller with a visible scrollbar, Next and the lesson button outside it', () => {
    show(od01(), false);
    fireEvent.press(screen.getByTestId('level-test-whynot-link'));
    const scroll = screen.getByTestId('level-test-scroll');
    expect(scroll.props.persistentScrollbar).toBe(true);
    expect(within(scroll).getByTestId('level-test-whynot')).toBeTruthy();
    expect(within(scroll).queryByTestId('level-test-next')).toBeNull();
    expect(screen.getByTestId('level-test-next')).toBeTruthy();
  });
});
