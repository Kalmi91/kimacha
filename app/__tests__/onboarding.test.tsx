// The onboarding: I speak -> I learn -> how much do you know, then the first word, the placement test or the level list.
// This screen runs at all only on a fresh install
// (app/_layout.tsx decides based on getOnboarding()), so the
// "only a fresh install sees it" condition is the root layout's responsibility, not this
// screen's; here we test the screen's OWN steps (language choice -> how much
// the learner knows -> level choice). Mock pattern: app/(tabs)/__tests__/pcicSpeak.test.tsx.


const mockReplace = jest.fn();
const mockPush = jest.fn();
jest.mock('expo-router', () => ({
  router: { replace: (...args: unknown[]) => mockReplace(...args), push: (...args: unknown[]) => mockPush(...args) },
}));

import { act, fireEvent, render } from '@testing-library/react-native';

import { setLanguage } from '@/lib/i18n';
import { setCloudGuest, subscribeGateRequests } from '@/lib/cloud/guest';
import { getDb } from '@/lib/database';
import { captureLearnLink } from '@/lib/learnLink';
import { loadBand } from '@/lib/pcicBands';
import OnboardingScreen from '../onboarding';

describe('OnboardingScreen: language and level step', () => {
  beforeEach(() => {
    mockReplace.mockClear();
  });

  it('starts with language choice, both buttons shown under a bilingual title', () => {
    const { getByText } = render(<OnboardingScreen />);

    expect(getByText('Which language do you speak? / ¿Qué idioma hablas?')).toBeTruthy();
    expect(getByText('English')).toBeTruthy();
    expect(getByText('Español')).toBeTruthy();
    expect(getByText('Magyar')).toBeTruthy();
    expect(getByText('Deutsch')).toBeTruthy();
  });

  it('the title is in the language the web start screens already use', () => {
    setLanguage('hu');
    const { getByText } = render(<OnboardingScreen />);
    expect(getByText('Milyen nyelven beszélsz?')).toBeTruthy();
    setLanguage('en');
  });

  it('after the "I speak" step comes "I learn", with the targets the supported pairs allow for that source', () => {
    const en = render(<OnboardingScreen />);
    fireEvent.press(en.getByText('English'));
    expect(en.getByText('Which language do you want to learn?')).toBeTruthy();
    expect(en.getByText('Español')).toBeTruthy();
    expect(en.getByText('Magyar')).toBeTruthy();
    expect(en.getByText('Deutsch')).toBeTruthy();
    expect(en.queryByText('English')).toBeNull();
    en.unmount();

    const es = render(<OnboardingScreen />);
    fireEvent.press(es.getByText('Español'));
    expect(es.getByText('¿Qué idioma quieres aprender?')).toBeTruthy();
    expect(es.getByText('English')).toBeTruthy();
    expect(es.getByText('Magyar')).toBeTruthy();
    expect(es.getByText('Deutsch')).toBeTruthy();
    expect(es.queryByText('Español')).toBeNull();
    es.unmount();

    const hu = render(<OnboardingScreen />);
    fireEvent.press(hu.getByText('Magyar'));
    // the interface switches to Hungarian right away (live preview)
    expect(hu.getByText('Milyen nyelvet szeretnél tanulni?')).toBeTruthy();
    expect(hu.getByText('English')).toBeTruthy();
    expect(hu.getByText('Español')).toBeTruthy();
    expect(hu.getByText('Deutsch')).toBeTruthy();
    expect(hu.queryByText('Magyar')).toBeNull();
    hu.unmount();

    // German: the interface switches to German, and the three other languages are offered
    const de = render(<OnboardingScreen />);
    fireEvent.press(de.getByText('Deutsch'));
    expect(de.getByText('Welche Sprache möchtest du lernen?')).toBeTruthy();
    expect(de.getByText('English')).toBeTruthy();
    expect(de.getByText('Español')).toBeTruthy();
    expect(de.getByText('Magyar')).toBeTruthy();
    expect(de.queryByText('Deutsch')).toBeNull();
  });

  it('every one of the twelve supported pairs saves as chosen', async () => {
    const pairs: [string, string, string, string][] = [
      ['English', 'Español', 'en', 'es'],
      ['English', 'Magyar', 'en', 'hu'],
      ['Español', 'English', 'es', 'en'],
      ['Español', 'Magyar', 'es', 'hu'],
      ['Magyar', 'English', 'hu', 'en'],
      ['Magyar', 'Español', 'hu', 'es'],
      ['English', 'Deutsch', 'en', 'de'],
      ['Español', 'Deutsch', 'es', 'de'],
      ['Magyar', 'Deutsch', 'hu', 'de'],
      ['Deutsch', 'English', 'de', 'en'],
      ['Deutsch', 'Español', 'de', 'es'],
      ['Deutsch', 'Magyar', 'de', 'hu'],
    ];
    for (const [speak, learn, source, target] of pairs) {
      const view = render(<OnboardingScreen />);
      fireEvent.press(view.getByText(speak));
      fireEvent.press(view.getByText(learn));
      // A1 is always offered, even on an empty deck
      fireEvent.press(view.getByTestId('onboarding-know-level'));
      fireEvent.press(view.getByTestId('onboarding-theme-next'));
      await act(async () => {
        fireEvent.press(view.getByText('A1'));
        await Promise.resolve();
      });
      expect(await getDb().getOnboarding()).toEqual({ source, target });
      view.unmount();
    }
  });

  it('"English" -> en→es: the level picker after "I know my level"', () => {
    const { getByText, queryByText } = render(<OnboardingScreen />);
    fireEvent.press(getByText('English'));
    fireEvent.press(getByText('Español'));

    expect(queryByText('Choose level')).toBeNull();
    fireEvent.press(getByText('I know my level'));
    fireEvent.press(getByText('Continue'));

    expect(getByText('Choose level')).toBeTruthy();
    expect(getByText('A1')).toBeTruthy();
    expect(getByText('Beginner')).toBeTruthy();
    expect(getByText('A2')).toBeTruthy();
    expect(getByText('B1')).toBeTruthy();
    // B2 and C1 can also be chosen (words-open b2.json, c1.json).
    expect(getByText('B2')).toBeTruthy();
    expect(getByText('Upper intermediate')).toBeTruthy();
    expect(getByText('C1')).toBeTruthy();
    expect(getByText('Advanced')).toBeTruthy();
  });

  it('choosing the en→es level saves the onboarding + the PCIC level, and navigates to the tabs', async () => {
    const { getByText } = render(<OnboardingScreen />);
    fireEvent.press(getByText('English'));
    fireEvent.press(getByText('Español'));
    fireEvent.press(getByText('I know my level'));
    fireEvent.press(getByText('Continue'));

    await act(async () => {
      fireEvent.press(getByText('Elementary'));
      await Promise.resolve();
    });

    expect(await getDb().getOnboarding()).toEqual({ source: 'en', target: 'es' });
    expect(await getDb().getPcicLevel()).toBe('A2');
    expect(mockReplace).toHaveBeenCalledWith('/(tabs)');
  });

  // above the level rows a visible entry point to the placement test; the rows stay.
  it('on the level step, under the rows there is the placement-test entry, and it leads to the placement screen', () => {
    const { getByText, getByTestId } = render(<OnboardingScreen />);
    fireEvent.press(getByText('English'));
    fireEvent.press(getByText('Español'));
    fireEvent.press(getByText('I know my level'));
    fireEvent.press(getByText('Continue'));

    expect(getByText('Elementary')).toBeTruthy();
    expect(getByText('Not sure? Take the 3-minute placement test')).toBeTruthy();
    fireEvent.press(getByTestId('placement-entry'));
    expect(mockPush).toHaveBeenCalledWith('/placement');
    expect(mockReplace).not.toHaveBeenCalled();
  });

  it('"Español" -> es→en: the level picker offers A1, A2, B1, B2 and C1', () => {
    const { getByText, queryByText } = render(<OnboardingScreen />);
    fireEvent.press(getByText('Español'));
    fireEvent.press(getByText('English'));

    fireEvent.press(getByText('Ya sé mi nivel'));
    fireEvent.press(getByText('Continuar'));

    expect(getByText('Elige el nivel')).toBeTruthy();
    expect(getByText('A1')).toBeTruthy();
    expect(getByText('Principiante')).toBeTruthy();
    expect(getByText('A2')).toBeTruthy();
    // B1 = en/b1.json, so it is offered in the es→en direction too.
    expect(getByText('B1')).toBeTruthy();
    // A1 = en a0+a1, A2 = en a2, the "no words yet" row does not appear.
    expect(queryByText('Todavía no hay palabras aquí')).toBeNull();
    // B2 = en/b2.json and C1 = en/c1.json, so both are offered in the es→en direction too.
    expect(getByText('B2')).toBeTruthy();
    expect(getByText('Intermedio alto')).toBeTruthy();
    expect(getByText('C1')).toBeTruthy();
    expect(getByText('Avanzado')).toBeTruthy();
  });

  it('"Magyar" -> hu→en: the level picker offers A1, A2, B1, B2 and C1 (the Hungarian gloss covers every English card)', () => {
    const { getByText } = render(<OnboardingScreen />);
    fireEvent.press(getByText('Magyar'));
    fireEvent.press(getByText('English'));
    fireEvent.press(getByText('Tudom a szintem'));
    fireEvent.press(getByText('Tovább'));

    for (const level of ['A1', 'A2', 'B1', 'B2', 'C1']) expect(getByText(level)).toBeTruthy();
  });

  it('choosing es→en A1 saves "es"/"en", always with level A1', async () => {
    const { getByText } = render(<OnboardingScreen />);
    fireEvent.press(getByText('Español'));
    fireEvent.press(getByText('English'));
    fireEvent.press(getByText('Ya sé mi nivel'));
    fireEvent.press(getByText('Continuar'));

    await act(async () => {
      fireEvent.press(getByText('A1'));
      await Promise.resolve();
    });

    expect(await getDb().getOnboarding()).toEqual({ source: 'es', target: 'en' });
    expect(await getDb().getPcicLevel()).toBe('A1');
    expect(mockReplace).toHaveBeenCalledWith('/(tabs)');
  });

  it('"I\'m new to it" goes, after the look, straight to the first word: the easy half of Hungarian A1', async () => {
    const { getByText, getByTestId } = render(<OnboardingScreen />);
    fireEvent.press(getByText('English'));
    fireEvent.press(getByText('Magyar'));
    expect(getByText('How much do you know already?')).toBeTruthy();
    fireEvent.press(getByTestId('onboarding-know-new'));
    await act(async () => fireEvent.press(getByTestId('onboarding-theme-next')));
    expect(await getDb().getOnboarding()).toEqual({ source: 'en', target: 'hu' });
    expect(await getDb().getPcicLevel()).toBe('A1');
    expect(await loadBand(getDb(), 'A1')).toBe('easy');
    expect(mockReplace).toHaveBeenCalledWith('/(tabs)');
  });

  it('a ?learn=hu link leaves out the two language questions', async () => {
    captureLearnLink('?learn=hu&src=x');
    try {
      const { getByText, getByTestId } = render(<OnboardingScreen />);
      expect(getByText('How much do you know already?')).toBeTruthy();
      fireEvent.press(getByTestId('onboarding-know-new'));
      await act(async () => fireEvent.press(getByTestId('onboarding-theme-next')));
      expect(await getDb().getOnboarding()).toEqual({ source: 'en', target: 'hu' });
      expect(await loadBand(getDb(), 'A1')).toBe('easy');
    } finally {
      captureLearnLink('');
    }
  });

  it('a ?learn= link to the visitor\'s own language asks as usual', () => {
    captureLearnLink('?learn=en');
    expect(render(<OnboardingScreen />).getByText('Which language do you speak? / ¿Qué idioma hablas?')).toBeTruthy();
    captureLearnLink('');
  });

  it('"I know some" opens the placement test', () => {
    mockPush.mockClear();
    const { getByText, getByTestId } = render(<OnboardingScreen />);
    fireEvent.press(getByText('English'));
    fireEvent.press(getByText('Magyar'));
    fireEvent.press(getByTestId('onboarding-know-test'));
    fireEvent.press(getByTestId('onboarding-theme-next'));
    expect(mockPush).toHaveBeenCalledWith('/placement');
  });

  it('a web guest can open the video and the sign-in from the first question, the Android app has neither', () => {
    const asked = jest.fn();
    const off = subscribeGateRequests(asked);
    const app = render(<OnboardingScreen />);
    expect(app.queryByTestId('onboarding-video')).toBeNull();
    expect(app.queryByTestId('onboarding-signin')).toBeNull();
    app.unmount();
    setCloudGuest(true);
    const web = render(<OnboardingScreen />);
    fireEvent.press(web.getByTestId('onboarding-video'));
    fireEvent.press(web.getByTestId('onboarding-signin'));
    expect(asked.mock.calls).toEqual([['howto'], ['choose']]);
    setCloudGuest(false);
    off();
  });
});
