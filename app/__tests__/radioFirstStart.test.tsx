// First start and Settings with the fourth look, Kitchen radio: it can be picked, stays on, and stands fourth.
jest.mock('expo-router', () => ({
  useRouter: () => ({ push: jest.fn(), navigate: jest.fn(), back: jest.fn() }),
  router: { replace: jest.fn(), push: jest.fn() },
}));

import { fireEvent, render, screen, within } from '@testing-library/react-native';
import * as RN from 'react-native';

import { getDb } from '@/lib/database';
import { setLanguage } from '@/lib/i18n';
import { ThemeProvider, useTheme } from '@/lib/ThemeContext';
import OnboardingScreen from '../onboarding';
import ThemesScreen from '../themes';
import { makeFlush } from '@/test-utils/flush';

jest.setTimeout(30000);

const flush = makeFlush(6);

function ActiveTheme() {
  const { theme, skin } = useTheme();
  return <RN.Text testID="active-theme">{`${skin}|${theme}`}</RN.Text>;
}

const App = () => (
  <ThemeProvider>
    <OnboardingScreen />
    <ActiveTheme />
  </ThemeProvider>
);

const active = () => screen.getByTestId('active-theme').props.children;
const selected = (id: string) => screen.getByTestId(`onboarding-theme-${id}`).props.accessibilityState.selected;

describe('Kitchen radio at the first start and in Settings', () => {
  beforeEach(async () => {
    await getDb().setGrammarPalette('brand');
    await getDb().setSkin(null);
  });
  afterEach(() => setLanguage('en'));

  async function toThemeStep() {
    const view = render(<App />);
    await flush();
    fireEvent.press(view.getByText('English'));
    fireEvent.press(view.getByText('Español'));
    fireEvent.press(view.getByTestId('onboarding-start'));
    fireEvent.press(view.getByTestId('onboarding-intro-start'));
    return view;
  }

  it('five looks are offered, the radio with its picture and name', async () => {
    await toThemeStep();
    const rows = screen.getAllByTestId(/^onboarding-theme-(?!name-|next|art-)/);
    expect(rows.map((n) => n.props.testID)).toEqual(['onboarding-theme-night', 'onboarding-theme-vonal', 'onboarding-theme-edes', 'onboarding-theme-radio', 'onboarding-theme-verseny', 'onboarding-theme-nepi']);
    expect(screen.getByTestId('onboarding-theme-art-radio')).toBeTruthy();
    expect(screen.getByText('Kitchen radio')).toBeTruthy();
    expect(screen.getByText('24 more looks are in Settings.')).toBeTruthy();
  });

  it('can be picked and is still on after a restart', async () => {
    const view = await toThemeStep();
    fireEvent.press(screen.getByTestId('onboarding-theme-radio'));
    await flush();
    expect(selected('radio')).toBe(true);
    fireEvent.press(screen.getByTestId('onboarding-theme-next'));
    await flush();
    expect(await getDb().getSkin()).toBe('radio');
    view.unmount();
    render(<App />);
    await flush();
    expect(active()).toBe('radio|radio-light');
  });

  it('is the fourth tile of "New looks" in Settings and can be started there', async () => {
    await getDb().setSkin('night');
    const view = render(<ThemeProvider><ThemesScreen /><ActiveTheme /></ThemeProvider>);
    await flush();
    const first = view.getAllByTestId(/^themes-group-/)[0];
    expect(within(first).getAllByTestId(/^theme-tile-/).map((n) => n.props.testID)).toEqual(['theme-tile-night', 'theme-tile-vonal', 'theme-tile-edes', 'theme-tile-radio', 'theme-tile-verseny', 'theme-tile-nepi']);
    fireEvent.press(view.getByTestId('theme-tile-radio'));
    await flush();
    expect(active()).toBe('radio|radio-light');
  });
});
