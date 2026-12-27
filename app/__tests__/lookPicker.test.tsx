// The look picker of a new learner (components/OnboardingSteps.tsx): six looks, each drawn in its own font and ground.

import { fireEvent, render, screen } from '@testing-library/react-native';
import * as RN from 'react-native';

import { ONBOARDING_SKINS } from '@/constants/Skins';
import { getDb } from '@/lib/database';
import { setLanguage, t } from '@/lib/i18n';
import { ThemeProvider } from '@/lib/ThemeContext';
import { OnboardingThemeStep } from '@/components/OnboardingSteps';
import { setPcicTarget, type PcicTarget } from '@/data/pcic';
import { makeFlush } from '@/test-utils/flush';

jest.setTimeout(30000);

const flush = makeFlush(6);

async function open(source = 'en', target: PcicTarget = 'es') {
  setLanguage(source);
  setPcicTarget(target, source);
  const view = render(<ThemeProvider newVisitor><OnboardingThemeStep titleStyle={{}} onNext={() => {}} /></ThemeProvider>);
  await flush();
  return view;
}

describe('The look picker', () => {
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

  it('shows exactly the 6 new looks, with the sample word and the "I know" pill', async () => {
    await open();
    for (const id of ONBOARDING_SKINS) expect(screen.getByTestId(`onboarding-theme-${id}`)).toBeTruthy();
    expect(screen.queryByTestId('onboarding-theme-kawaii')).toBeNull();
    expect(screen.getAllByText('el carro')).toHaveLength(6);
    expect(screen.getAllByText('I know')).toHaveLength(6);
  });

  it('every theme row also shows the theme name under the sample word', async () => {
    await open();
    for (const id of ONBOARDING_SKINS) {
      expect(screen.getByTestId(`onboarding-theme-name-${id}`).props.children).toBe(t().skins.names[id]);
    }
  });

  it('on the Spanish UI the sample word is "the car", the pill is "Lo sé"', async () => {
    await open('es', 'en');
    expect(screen.getAllByText('the car')).toHaveLength(6);
    expect(screen.getAllByText('Lo sé')).toHaveLength(6);
    expect(screen.getByText('En Ajustes hay 24 aspectos más.')).toBeTruthy();
  });

  it('the sample word is in the learned language: "az autó" when learning Hungarian, "the car" on hu→en', async () => {
    for (const [source, target, word] of [['en', 'hu', 'az autó'], ['hu', 'en', 'the car'], ['hu', 'es', 'el carro']] as const) {
      const view = await open(source, target);
      expect(view.getAllByText(word)).toHaveLength(6);
      view.unmount();
    }
  });

  it('every row is drawn with its own theme font and background', async () => {
    await open();
    const fonts = screen.getAllByText('el carro').map((n) => RN.StyleSheet.flatten(n.props.style).fontFamily);
    // ONBOARDING_SKINS order: night, vonal, edes, radio, verseny, nepi
    // the night row's word font is null = today's system font, so there is no fontFamily
    expect(fonts).toEqual([undefined, 'Jost', 'Pacifico', 'Bitter-Bold', 'BarlowCondensed-ExtraBold', 'YesevaOne']);
  });

  it('on tap the theme is saved immediately (setSkin), the selected row is marked', async () => {
    await open();
    expect(screen.getByTestId('onboarding-theme-night').props.accessibilityState).toMatchObject({ selected: true });
    for (const id of ['brutal', 'csillampony', 'gamer']) expect(screen.queryByTestId(`onboarding-theme-${id}`)).toBeNull();

    fireEvent.press(screen.getByTestId('onboarding-theme-vonal'));
    await flush();
    expect(await getDb().getSkin()).toBe('vonal');
    expect(screen.getByTestId('onboarding-theme-vonal').props.accessibilityState).toMatchObject({ selected: true });
    expect(screen.getByTestId('onboarding-theme-night').props.accessibilityState).toMatchObject({ selected: false });

    fireEvent.press(screen.getByTestId('onboarding-theme-edes'));
    await flush();
    expect(await getDb().getSkin()).toBe('edes');
  });
});
