// The Practice tab games sit in GameFrame: its header row is the shared round header (no exit, a tab screen has nothing
// to leave), with the level counter and progress text in the middle, the XP chip and the feedback button.
// Mock pattern: GameFrame.test.tsx.

jest.mock('expo-router', () => require('@/test-utils/mocks').focusEffectRouterMock());
jest.mock('@/lib/buildFlavor', () => ({ IS_PLAY_BUILD: false, FEEDBACK_URL: 'https://example.test/feedback' }));

import { render, within } from '@testing-library/react-native';
import { Text } from 'react-native';

import GameFrame from '@/components/practice/GameFrame';
import { getDb } from '@/lib/database';
import { t } from '@/lib/i18n';
import { ThemeProvider } from '@/lib/ThemeContext';
import { makeFlush } from '@/test-utils/flush';

jest.setTimeout(30000);

const flush = makeFlush(12);

describe.each(['brand', 'classic'] as const)('GameFrame round header, palette %s', (palette) => {
  beforeEach(async () => {
    await getDb().setGrammarPalette(palette);
  });

  it('the header row is the round header: counter, progress text, XP chip, feedback button, and no exit', async () => {
    const view = render(
      <ThemeProvider>
        <GameFrame testID="frame" target="es" currentCard="practice-test:o1" progress={{ text: '2/5', label: 'Word 2 of 5', done: 2, total: 5 }}>
          <Text>content</Text>
        </GameFrame>
      </ThemeProvider>,
    );
    await flush();
    const header = within(view.getByTestId('game-header')).getByTestId('round-header');
    expect(within(view.getByTestId('game-header')).getByTestId('level-counter')).toBeTruthy();
    expect(within(header).queryByTestId('level-counter')).toBeNull();
    expect(within(header).getByText('2/5')).toBeTruthy();
    expect(within(header).getByText(/XP/)).toBeTruthy();
    expect(within(header).getByLabelText(t().feedback.button)).toBeTruthy();
    expect(within(header).queryByText('✕')).toBeNull();
    expect(within(header).queryByText('←')).toBeNull();
    view.unmount();
  });
});
