// R20: the `speechTalk` text group exists in all four languages with the same keys and no empty text.
import de from '@/lib/i18n/de';
import en from '@/lib/i18n/en';
import es from '@/lib/i18n/es';
import hu from '@/lib/i18n/hu';

const groups = { en: en.speechTalk, hu: hu.speechTalk, de: de.speechTalk, es: es.speechTalk } as Record<string, Record<string, unknown>>;

describe('speechTalk texts (R20)', () => {
  it('has the same keys in every language', () => {
    const keys = Object.keys(groups.en).sort();
    expect(keys.length).toBeGreaterThan(20);
    for (const lang of Object.keys(groups)) expect(Object.keys(groups[lang]).sort()).toEqual(keys);
  });

  it('has no empty text', () => {
    for (const [lang, group] of Object.entries(groups)) {
      for (const [key, value] of Object.entries(group)) {
        const text = typeof value === 'function' ? (value as (...a: unknown[]) => string)(3, 'x') : value;
        expect([lang, key, typeof text === 'string' && text.trim().length > 0]).toEqual([lang, key, true]);
      }
    }
  });
});
