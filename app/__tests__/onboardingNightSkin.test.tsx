// The Night skin in the first-start theme picker: the first choice, drawn in its own navy and pink,
// preselected for a new user, saved and still there after a restart.

jest.mock('expo-router', () => ({
  router: { replace: jest.fn() },
}));

import { fireEvent, render, screen } from '@testing-library/react-native';
import * as RN from 'react-native';

import { DEFAULT_SKIN, ONBOARDING_SKINS } from '@/constants/Skins';
import { getDb } from '@/lib/database';
import { setLanguage } from '@/lib/i18n';
import { ThemeProvider, useTheme } from '@/lib/ThemeContext';
import OnboardingScreen from '../onboarding';
import { makeFlush } from '@/test-utils/flush';

jest.setTimeout(30000);

const flush = makeFlush(6);

function ActiveTheme() {
  return <RN.Text testID="active-theme">{useTheme().theme}</RN.Text>;
}

const App = () => (
  <ThemeProvider>
    <OnboardingScreen />
    <ActiveTheme />
  </ThemeProvider>
);

async function toThemeStep(speak = 'English', learn = 'Español') {
  const view = render(<App />);
  await flush();
  fireEvent.press(view.getByText(speak));
  fireEvent.press(view.getByText(learn));
  fireEvent.press(view.getByTestId('onboarding-start'));
  fireEvent.press(view.getByTestId('onboarding-intro-start'));
  return view;
}

const selected = (id: string) => screen.getByTestId(`onboarding-theme-${id}`).props.accessibilityState.selected;
const activeTheme = () => screen.getByTestId('active-theme').props.children;

// Every style in the row, flattened.
function rowStyles(id: string): RN.ViewStyle[] {
  return screen
    .getByTestId(`onboarding-theme-${id}`)
    .findAll((n) => n.props.style !== undefined)
    .map((n) => RN.StyleSheet.flatten(n.props.style));
}

describe('Onboarding: the Night skin', () => {
  let scheme: jest.SpyInstance;
  beforeEach(async () => {
    scheme = jest.spyOn(RN, 'useColorScheme').mockReturnValue('light');
    await getDb().setGrammarPalette('brand');
    await getDb().setSkin(null);
  });
  afterEach(() => {
    scheme.mockRestore();
    setLanguage('en');
  });

  it('is offered once, first, and is not the fallback of a user who never chose', () => {
    expect(ONBOARDING_SKINS.filter((id) => id === 'night')).toHaveLength(1);
    expect(ONBOARDING_SKINS[0]).toBe('night');
    expect(DEFAULT_SKIN).not.toBe('night');
  });

  it.each([
    ['English', 'Español', 'Night'],
    ['Español', 'English', 'Noche'],
    ['Magyar', 'English', 'Éjszaka'],
    ['Deutsch', 'English', 'Nacht'],
  ])('is named on the %s UI', async (speak, learn, name) => {
    await toThemeStep(speak, learn);
    expect(screen.getByTestId('onboarding-theme-name-night').props.children).toBe(name);
    expect(screen.getByRole('button', { name })).toBeTruthy();
  });

  it.each(['light', 'dark'] as const)('is preselected on a %s phone, and going on without a tap saves it', async (mode) => {
    scheme.mockReturnValue(mode);
    await toThemeStep();
    expect(selected('night')).toBe(true);
    expect(screen.queryByTestId(`onboarding-theme-${DEFAULT_SKIN}`)).toBeNull();
    fireEvent.press(screen.getByTestId('onboarding-theme-next'));
    await flush();
    expect(await getDb().getSkin()).toBe('night');
    expect(activeTheme()).toBe('night-dark');
  });

  it('the row shows the navy background and the pink button, on a light phone too', async () => {
    await toThemeStep();
    const fills = rowStyles('night').map((s) => s.backgroundColor);
    expect(fills).toContain('#0F172A');
    expect(fills).toContain('#F472B6');
  });

  it('a tap applies and saves it, and it is still on after a restart', async () => {
    const view = await toThemeStep();
    fireEvent.press(screen.getByTestId('onboarding-theme-night'));
    await flush();
    expect(selected('night')).toBe(true);
    expect(screen.queryByTestId(`onboarding-theme-${DEFAULT_SKIN}`)).toBeNull();
    expect(selected('vonal')).toBe(false);
    expect(activeTheme()).toBe('night-dark');
    expect(await getDb().getSkin()).toBe('night');
    view.unmount();

    render(<App />);
    await flush();
    expect(activeTheme()).toBe('night-dark');
  });
});
