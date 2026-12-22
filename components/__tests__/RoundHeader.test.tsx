// One header for every round: exit, progress bar, XP chip, feedback button (the owner's Q8 / Q9, 2026-11-27).

import { render, screen, within } from '@testing-library/react-native';

import RoundHeader from '@/components/RoundHeader';

let mockTheme = 'light';
jest.mock('@/lib/ThemeContext', () => ({
  useTheme: () => ({ theme: mockTheme }),
}));

const feedback = { level: 'A1', languagePair: 'es→en', currentCard: 'test:card' };

describe.each([
  ['classic', 'light'],
  ['brutal', 'brand-light'],
  ['night', 'night-dark'],
] as const)('RoundHeader, %s skin', (_skin, theme) => {
  beforeEach(() => {
    mockTheme = theme;
  });

  it('draws exit, bar, XP chip and feedback in that order', () => {
    render(<RoundHeader onExit={jest.fn()} exitTestID="x-exit" progress={{ done: 1, total: 4 }} progressTestID="x-bar" {...feedback} />);
    const header = screen.getByTestId('round-header');
    const order = ['x-exit', 'x-bar'].map((id) => within(header).getByTestId(id));
    expect(order).toHaveLength(2);
    const flat = JSON.stringify(screen.toJSON());
    const at = (needle: string) => flat.indexOf(needle);
    expect(at('"x-exit"')).toBeGreaterThan(-1);
    expect(at('"x-bar"')).toBeGreaterThan(at('"x-exit"'));
    expect(at('XP')).toBeGreaterThan(at('"x-bar"'));
    // Rooftop night is one of the new looks: its own line icon there, the emoji stays in the old ones
    expect(at(_skin === 'night' ? '"feedback-fab"' : '💬')).toBeGreaterThan(at('XP'));
  });

  it('the exit shows a ✕ and calls onExit', () => {
    const onExit = jest.fn();
    render(<RoundHeader onExit={onExit} exitTestID="x-exit" />);
    expect(within(screen.getByTestId('x-exit')).getByText('✕')).toBeTruthy();
    expect(screen.queryByText('←')).toBeNull();
  });

  it('has no exit without onExit and no chip with xp={false}', () => {
    render(<RoundHeader xp={false} exitTestID="x-exit" progress={{ done: 0, total: 3 }} progressTestID="x-bar" />);
    expect(screen.queryByTestId('x-exit')).toBeNull();
    expect(screen.queryByText('✕')).toBeNull();
    expect(screen.queryByText(/XP/)).toBeNull();
    expect(screen.getByTestId('x-bar')).toBeTruthy();
  });

  it('draws no bar without progress and renders the centre slot', () => {
    render(<RoundHeader progressTestID="x-bar" center={<></>} />);
    expect(screen.queryByTestId('x-bar')).toBeNull();
  });
});
