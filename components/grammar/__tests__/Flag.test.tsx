import { render, screen } from '@testing-library/react-native';

import Flag from '@/components/grammar/Flag';
import { setLanguage } from '@/lib/i18n';

describe('the flag component', () => {
  afterEach(() => setLanguage('en'));

  it.each([
    ['en', { es: 'Spain', mx: 'Mexico', co: 'Colombia', ar: 'Argentina', la: 'Latin America' }],
    ['hu', { es: 'Spanyolország', mx: 'Mexikó', co: 'Kolumbia', ar: 'Argentína', la: 'Latin-Amerika' }],
    ['de', { es: 'Spanien', mx: 'Mexiko', co: 'Kolumbien', ar: 'Argentinien', la: 'Lateinamerika' }],
    ['es', { es: 'España', mx: 'México', co: 'Colombia', ar: 'Argentina', la: 'Latinoamérica' }],
  ] as const)('names every country in the app language (%s)', (lang, names) => {
    setLanguage(lang);
    for (const [country, name] of Object.entries(names)) {
      const view = render(<Flag country={country as 'es'} />);
      expect(screen.getByLabelText(name)).toBeTruthy();
      view.unmount();
    }
  });

  it('is drawn with views, no emoji', () => {
    const view = render(<Flag country="mx" />);
    expect(screen.getByTestId('flag-mx')).toBeTruthy();
    expect(JSON.stringify(screen.toJSON())).not.toMatch(/[\u{1F1E6}-\u{1F1FF}]/u);
    view.unmount();
  });
});
