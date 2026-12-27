// Accessibility: the icon-only back arrow of the sub-screens and the onboarding controls
// carry a role and a localized label (EN + ES). Mock pattern: themes.test.tsx, onboarding.test.tsx.

const mockBack = jest.fn();
const mockReplace = jest.fn();
jest.mock('expo-router', () => ({
  useRouter: () => ({ push: jest.fn(), navigate: jest.fn(), back: mockBack }),
  router: { replace: (...args: unknown[]) => mockReplace(...args), push: jest.fn() },
}));

import { fireEvent, render } from '@testing-library/react-native';

import { ONBOARDING_SKINS } from '@/constants/Skins';
import { getDb } from '@/lib/database';
import { setLanguage, t } from '@/lib/i18n';
import { ThemeProvider } from '@/lib/ThemeContext';
import CreditsScreen from '../credits';
import OnboardingScreen from '../onboarding';
import ThemeMixScreen from '../theme-mix';
import ThemesScreen from '../themes';
import { makeFlush } from '@/test-utils/flush';

jest.setTimeout(30000);

const flush = makeFlush(6);

describe('a11y: back arrow of the sub-screens', () => {
  afterEach(() => setLanguage('en'));

  const screens: [string, () => React.JSX.Element][] = [
    ['Credits', () => <CreditsScreen />],
    ['Themes', () => <ThemesScreen />],
    ['Theme mix', () => <ThemeMixScreen />],
  ];

  describe.each(['classic', 'brand'] as const)('palette %s', (palette) => {
    it.each(screens)('%s: the ← is a button named "Back" and goes back', async (_name, screen) => {
      await getDb().setGrammarPalette(palette);
      mockBack.mockClear();
      const view = render(<ThemeProvider>{screen()}</ThemeProvider>);
      await flush();
      const back = view.getByLabelText('Back');
      expect(back.props.accessibilityRole).toBe('button');
      fireEvent.press(back);
      expect(mockBack).toHaveBeenCalledTimes(1);
      view.unmount();
    });
  });

  it('Spanish UI: the label is "Atrás"', async () => {
    await getDb().setGrammarPalette('classic');
    setLanguage('es');
    const view = render(<ThemeProvider><CreditsScreen /></ThemeProvider>);
    await flush();
    expect(view.getByLabelText('Atrás')).toBeTruthy();
    expect(view.queryByLabelText('Back')).toBeNull();
    view.unmount();
  });
});

describe('a11y: onboarding controls', () => {
  afterEach(() => setLanguage('en'));

  it('language, level and look controls are named buttons; a theme tile is named by its theme', async () => {
    await getDb().setGrammarPalette('classic');
    const view = render(<ThemeProvider><OnboardingScreen /></ThemeProvider>);
    await flush();
    expect(view.getByRole('button', { name: 'English' })).toBeTruthy();
    expect(view.getByRole('button', { name: 'Español' })).toBeTruthy();
    expect(view.getByRole('button', { name: 'Magyar' })).toBeTruthy();
    fireEvent.press(view.getByRole('button', { name: 'English' }));
    // the "I learn" step has named buttons too
    expect(view.getByRole('button', { name: 'Magyar' })).toBeTruthy();
    fireEvent.press(view.getByRole('button', { name: 'Español' }));
    for (const name of ["I'm new to it", 'I know some: 3-minute test', 'I know my level']) expect(view.getByRole('button', { name })).toBeTruthy();
    fireEvent.press(view.getByRole('button', { name: "I'm new to it" }));
    // look picker: every tile is a button whose name is the theme's name, not the sample text.
    for (const id of ONBOARDING_SKINS) {
      const tile = view.getByTestId(`onboarding-theme-${id}`);
      expect(tile.props.accessibilityRole).toBe('button');
      expect(tile.props.accessibilityLabel).toBe(t().skins.names[id]);
    }
    expect(view.getByRole('button', { name: 'Continue' })).toBeTruthy();
    view.unmount();
  });
});
