// T3: the mock exam gives no right / wrong feedback on its option tiles: picking one marks it selected, nothing else is
// ever marked, and no check / cross mark or answer box appears before the exam is finished (owner decision Q4, 2026-11-27).

import { useState } from 'react';
import { fireEvent, render } from '@testing-library/react-native';

import { authoredTasks } from '@/lib/exam/mock/authored';
import type { MockTarget, MockTask, MockTaskAnswer } from '@/lib/exam/mock/types';
import { ThemeProvider } from '@/lib/ThemeContext';
import { fixturePapers } from '@/test-utils/mockExamFixtures';
import MockTaskCard from '../MockTaskCard';

jest.mock('@/lib/speech', () => ({ speak: jest.fn(), speakSequence: jest.fn(), stop: jest.fn(), stopSpeaking: jest.fn() }));

function Harness({ task, target }: { task: MockTask; target: MockTarget }) {
  const [answer, setAnswer] = useState<MockTaskAnswer>({});
  return (
    <ThemeProvider>
      <MockTaskCard task={task} answer={answer} target={target} canSpeak glossary={[]} onAnswer={(k, v) => setAnswer((a) => ({ ...a, [k]: v }))} />
    </ThemeProvider>
  );
}

const show = (task: MockTask, target: MockTarget = 'es') => render(<Harness task={task} target={target} />);
const selected = (view: ReturnType<typeof show>, id: string) => view.getByTestId(id).props.accessibilityState.selected as boolean;
const noFeedback = (view: ReturnType<typeof show>) => {
  const dump = JSON.stringify(view.toJSON());
  expect(dump).not.toMatch(/[✓✗]/);
  expect(view.queryByTestId('exam-next')).toBeNull();
  expect(view.queryByTestId('mock-feedback')).toBeNull();
};

describe('mock exam option tiles: selected only, never right / wrong', () => {
  it('passage_mc (MockOptions): the picked tile is selected, the others are not, no feedback', () => {
    const task = authoredTasks('es', 'B1', 'reading', 0, 1, fixturePapers('es', 'B1'))[1];
    const view = show(task);
    expect(selected(view, 'mock-option-q0-2')).toBe(false);
    fireEvent.press(view.getByTestId('mock-option-q0-2'));
    expect(selected(view, 'mock-option-q0-2')).toBe(true);
    expect(selected(view, 'mock-option-q0-0')).toBe(false);
    fireEvent.press(view.getByTestId('mock-option-q0-0'));
    expect(selected(view, 'mock-option-q0-0')).toBe(true);
    expect(selected(view, 'mock-option-q0-2')).toBe(false);
    noFeedback(view);
  });

  it('gap_mc (the older option list of MockTaskCard): selected only, no feedback', () => {
    const task = {
      id: 'g',
      skill: 'reading',
      instruction: 'Elige.',
      kind: 'gap_mc',
      gaps: [{ text: 'Yo ___ casa.', options: ['tengo', 'tiene', 'tienes'], correct: 0 }],
    } as MockTask;
    const view = show(task);
    fireEvent.press(view.getByTestId('mock-option-g0-1'));
    expect(selected(view, 'mock-option-g0-1')).toBe(true);
    expect(selected(view, 'mock-option-g0-0')).toBe(false);
    noFeedback(view);
  });

  it('essay chooser: picking the other choice selects it, no feedback', () => {
    const task = authoredTasks('es', 'B2', 'writing', 0, 1, fixturePapers('es', 'B2'))[1];
    const choices = (task as { choices: { id: string }[] }).choices;
    const view = show(task);
    const [a, b] = choices;
    expect(selected(view, `mock-essay-choice-${a.id}`)).toBe(true);
    fireEvent.press(view.getByTestId(`mock-essay-choice-${b.id}`));
    expect(selected(view, `mock-essay-choice-${b.id}`)).toBe(true);
    expect(selected(view, `mock-essay-choice-${a.id}`)).toBe(false);
    noFeedback(view);
  });
});
