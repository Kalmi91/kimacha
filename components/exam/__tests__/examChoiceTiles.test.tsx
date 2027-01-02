// T4 (exam choice card): after a wrong pick the picked tile is wrong (cross) and the correct one right (check), both
// disabled; the placement card shows no feedback at all (the test does not teach).

import { fireEvent, render } from '@testing-library/react-native';

import { ThemeProvider } from '@/lib/ThemeContext';
import ExamChoiceCard from '../ExamChoiceCard';
import PlacementQuestionCard from '../PlacementQuestionCard';

describe('ExamChoiceCard tiles', () => {
  const show = () => {
    const onDone = jest.fn();
    const view = render(
      <ThemeProvider>
        <ExamChoiceCard heading="h" text="t" options={['uno', 'dos', 'tres']} correctIndex={1} onDone={onDone} />
      </ThemeProvider>
    );
    return { view, onDone };
  };

  it('a wrong pick: the picked tile shows a cross and is selected, the correct one a check', () => {
    const { view, onDone } = show();
    fireEvent.press(view.getByTestId('exam-option-0'));
    expect(onDone).not.toHaveBeenCalled();
    expect(view.getByTestId('exam-option-0')).toHaveTextContent('✗ uno');
    expect(view.getByTestId('exam-option-1')).toHaveTextContent('✓ dos');
    expect(view.getByTestId('exam-option-2')).toHaveTextContent(/^tres$/);
    expect(view.getByTestId('exam-option-0').props.accessibilityState.selected).toBe(true);
    expect(view.getByTestId('exam-option-2').props.accessibilityState.selected).toBe(false);
  });

  it('a right pick hands the result over at once', () => {
    const { view, onDone } = show();
    fireEvent.press(view.getByTestId('exam-option-1'));
    expect(onDone).toHaveBeenCalledWith(true, 'dos');
  });

  it('the tiles are the shared OptionTile: they carry the accessibility state', () => {
    const { view } = show();
    expect(view.getByTestId('exam-option-0').props.accessibilityState).toMatchObject({ disabled: false });
  });
});

describe('ExamChoiceCard translation', () => {
  it('is shown only after a tap on its link', () => {
    const view = render(
      <ThemeProvider>
        <ExamChoiceCard heading="h" text="Hola" tr="Hi there" options={['uno', 'dos']} correctIndex={1} onDone={jest.fn()} />
      </ThemeProvider>
    );
    expect(view.queryByText('Hi there')).toBeNull();
    fireEvent.press(view.getByTestId('exam-text-tr-link'));
    expect(view.getByText('Hi there')).toBeTruthy();
    expect(view.queryByTestId('exam-text-tr-link')).toBeNull();
  });
});

describe('PlacementQuestionCard tiles', () => {
  it('a tap answers at once and no tile shows a check or a cross', () => {
    const onDone = jest.fn();
    const view = render(
      <ThemeProvider>
        <PlacementQuestionCard text="t" options={['uno', 'dos']} correctIndex={1} onDone={onDone} />
      </ThemeProvider>
    );
    fireEvent.press(view.getByTestId('placement-option-0'));
    expect(onDone).toHaveBeenCalledWith(false);
    expect(JSON.stringify(view.toJSON())).not.toMatch(/[✓✗]/);
    expect(view.getByTestId('placement-option-0').props.accessibilityState).toMatchObject({ selected: false });
  });
});
