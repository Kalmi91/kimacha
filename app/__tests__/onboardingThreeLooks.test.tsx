// First start: a new user sees Rooftop night from the first screen, can pick one of three looks, and a
// user who already uses the app keeps the look they had.
jest.mock('expo-router', () => ({
  router: { replace: jest.fn(), push: jest.fn() },
}));

import { fireEvent, render, screen } from '@testing-library/react-native';
import * as RN from 'react-native';

import { getDb } from '@/lib/database';
import { loadBand } from '@/lib/pcicBands';
import { setLanguage } from '@/lib/i18n';
import { ThemeProvider, useTheme } from '@/lib/ThemeContext';
import OnboardingScreen from '../onboarding';
import { OnboardingThemeStep } from '@/components/OnboardingSteps';
import { makeFlush } from '@/test-utils/flush';

jest.setTimeout(30000);

const flush = makeFlush(6);

function ActiveTheme() {
  const { theme, skin } = useTheme();
  return <RN.Text testID="active-theme">{`${skin}|${theme}`}</RN.Text>;
}

const App = () => (
  <ThemeProvider newVisitor>
    <OnboardingThemeStep titleStyle={{}} onNext={() => {}} />
    <ActiveTheme />
  </ThemeProvider>
);

const active = () => screen.getByTestId('active-theme').props.children;
const selected = (id: string) => screen.getByTestId(`onboarding-theme-${id}`).props.accessibilityState.selected;

// The database is shared inside the file: the "existing user" cases must stay last.
describe('Onboarding: the three looks', () => {
  beforeEach(async () => {
    await getDb().setGrammarPalette('brand');
    await getDb().setSkin(null);
  });
  afterEach(() => setLanguage('en'));

  async function toThemeStep() {
    const view = render(<App />);
    await flush();
    return view;
  }

  it('going on without a tap saves Rooftop night', async () => {
    await toThemeStep();
    fireEvent.press(screen.getByTestId('onboarding-theme-next'));
    await flush();
    expect(await getDb().getSkin()).toBe('night');
  });

  it.each([
    ['night', 'night-dark'],
    ['vonal', 'vonal-light'],
    ['edes', 'edes-light'],
  ])('%s can be picked and is still on after a restart', async (id, theme) => {
    const view = await toThemeStep();
    fireEvent.press(screen.getByTestId(`onboarding-theme-${id}`));
    await flush();
    expect(selected(id)).toBe(true);
    fireEvent.press(screen.getByTestId('onboarding-theme-next'));
    await flush();
    expect(await getDb().getSkin()).toBe(id);
    view.unmount();
    render(<App />);
    await flush();
    expect(active()).toBe(`${id}|${theme}`);
  });

  it('offers five looks, each with its picture and name, and no old look; says where the others are', async () => {
    await toThemeStep();
    const rows = screen.getAllByTestId(/^onboarding-theme-(?!name-|next|art-)/);
    expect(rows.map((n) => n.props.testID)).toEqual(['onboarding-theme-night', 'onboarding-theme-vonal', 'onboarding-theme-edes', 'onboarding-theme-radio', 'onboarding-theme-verseny', 'onboarding-theme-nepi']);
    for (const id of ['night', 'vonal', 'edes', 'radio', 'verseny', 'nepi']) expect(screen.getByTestId(`onboarding-theme-art-${id}`)).toBeTruthy();
    expect(screen.queryByTestId('onboarding-theme-brutal')).toBeNull();
    expect(screen.getByText('24 more looks are in Settings.')).toBeTruthy();
  });

  it('a new user is in Rooftop night on every onboarding step, and the last answer saves it', async () => {
    const view = render(<ThemeProvider><OnboardingScreen /><ActiveTheme /></ThemeProvider>);
    await flush();
    expect(active()).toBe('night|night-dark');
    fireEvent.press(view.getByText('English'));
    expect(active()).toBe('night|night-dark');
    fireEvent.press(view.getByText('Magyar'));
    expect(active()).toBe('night|night-dark');
    fireEvent.press(view.getByTestId('onboarding-know-new'));
    expect(selected('night')).toBe(true);
    fireEvent.press(view.getByTestId('onboarding-theme-next'));
    await flush();
    expect(await getDb().getSkin()).toBe('night');
    expect(await getDb().getPcicLevel()).toBe('A1');
    expect(await loadBand(getDb(), 'A1')).toBe('easy');
  });

  it('an existing user with no saved look keeps the old one', async () => {
    await getDb().setOnboarding('en', 'es');
    await toThemeStep();
    expect(active()).toMatch(/^brutal\|brand-/);
    fireEvent.press(screen.getByTestId('onboarding-theme-next'));
    await flush();
    expect(await getDb().getSkin()).toBeNull();
  });
});
