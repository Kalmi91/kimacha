// FB861: the small test (context grammar-small-test:A2:cs-form-08) shows a form item as an exam type card with a plain
// question string; the grammar term in it ("superlative") must be tappable and show its definition.

import { fireEvent, render, screen } from '@testing-library/react-native';

import LevelTestFeedback from '../LevelTestFeedback';
import TestQuestionView from '../TestQuestionView';
import { questionOfItem } from '@/lib/grammar/lessonTest';
import { lessonFor } from '@/lib/grammar/syllabus';
import { termDefinition } from '@/lib/grammar/termDefinitions';
import type { GrammarItem } from '@/lib/games/content';

jest.mock('@/lib/speech', () => require('@/test-utils/mocks').speechMock());

function question() {
  const lesson = lessonFor('es', 'comparativos-superlativos');
  if (!lesson) throw new Error('lesson missing');
  const item = lesson.items.find((i) => i.id === 'cs-form-08') as GrammarItem;
  const q = questionOfItem(item, lesson, 'es', 'en', 1);
  if (!q) throw new Error('no question');
  return { q, lesson };
}

it('tapping "superlative" in the small-test question opens a window with the definition that says the task counts as wrong', () => {
  const { q } = question();
  render(<TestQuestionView q={q} learnedLang="es" strictAccents={false} onDone={jest.fn()} />);
  expect(screen.getByTestId('exam-prompt')).toHaveTextContent(/superlative/);
  expect(screen.queryByTestId('exam-term-definition')).toBeNull();
  fireEvent.press(screen.getByTestId('exam-term'));
  expect(screen.getByTestId('exam-term-definition').props.children).toBe(termDefinition('superlativo', 'en'));
  expect(screen.getByTestId('exam-term-counts')).toHaveTextContent('This task now counts as wrong');
  fireEvent.press(screen.getByTestId('exam-term-ok'));
  expect(screen.queryByTestId('exam-term-popup')).toBeNull();
});

// FB915 (context grammar-small-test:A2:eg-form-03): "what is a gerund" must be tappable too.
it('tapping "gerundio" in the small-test question shows the definition', () => {
  const lesson = lessonFor('es', 'estar-gerundio')!;
  const q = questionOfItem(lesson.items.find((i) => i.id === 'eg-form-03') as GrammarItem, lesson, 'es', 'en', 1)!;
  render(<TestQuestionView q={q} learnedLang="es" strictAccents={false} onDone={jest.fn()} />);
  fireEvent.press(screen.getByTestId('exam-term'));
  expect(screen.getByTestId('exam-term-definition')).toHaveTextContent(/going on right now/);
});

it.each([
  [false, 'el menor', [true, 'el menor']],
  [true, 'el menor', [false, 'el menor', 'right']],
  [true, 'el mayor', [false, 'el mayor', 'wrong']],
])('word looked up: %s, typed "%s": a looked-up task never counts as right', (looked, typed, result) => {
  const { q } = question();
  const onDone = jest.fn();
  render(<TestQuestionView q={q} learnedLang="es" strictAccents={false} instant onDone={onDone} />);
  if (looked) {
    fireEvent.press(screen.getByTestId('exam-term'));
    fireEvent.press(screen.getByTestId('exam-term-ok'));
  }
  fireEvent.changeText(screen.getByTestId('exam-input'), typed);
  fireEvent.press(screen.getByTestId('exam-check'));
  expect(onDone).toHaveBeenCalledWith(...result);
});

it('the panel after it: counts as wrong, says why, and offers no "I mistyped"', () => {
  const { q } = question();
  render(<LevelTestFeedback q={q} ok={false} given="el menor" lookedUp="right" onNext={jest.fn()} onAccept={jest.fn()} />);
  expect(screen.getByTestId('level-test-feedback-badge')).toHaveTextContent(/Counts as wrong/);
  expect(screen.getByTestId('level-test-feedback-looked-up')).toBeTruthy();
  expect(screen.queryByTestId('level-test-accept')).toBeNull();
  expect(screen.queryByTestId('answer-compare-typed')).toBeNull();
});

it('a form question without a known term has no tappable term', () => {
  const { q, lesson } = question();
  const view = { ...q, view: { ...(q.view as object), term: undefined } } as typeof q;
  render(<TestQuestionView q={view} learnedLang="es" strictAccents={false} onDone={jest.fn()} />);
  expect(screen.queryByTestId('exam-term')).toBeNull();
  expect(lesson.items.length).toBeGreaterThan(0);
});
