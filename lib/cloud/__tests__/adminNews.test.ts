// The news part of the owner's /admin page (cloud/admin.ts).
import fs from 'fs';
import path from 'path';

import { ADMIN_PAGE } from '../../../cloud/admin';

const script = ADMIN_PAGE.slice(ADMIN_PAGE.indexOf('<script>') + 8, ADMIN_PAGE.indexOf('</script>'));

describe('admin page: news', () => {
  it('has the form above the tables, hidden until the key is right, English required only', () => {
    expect(ADMIN_PAGE).toContain('<section id="news" hidden>');
    expect(ADMIN_PAGE.indexOf('<section id="news"')).toBeLessThan(ADMIN_PAGE.indexOf('<table>'));
    expect(ADMIN_PAGE).toContain('>Közzététel</button>');
    for (const lang of ['en', 'hu', 'es', 'de']) {
      for (const field of [`id="news_${lang}_title"`, `id="news_${lang}_body"`]) {
        const tag = ADMIN_PAGE.split('\n').find((line) => line.includes(field))!;
        expect([field, tag.includes(' required')]).toEqual([field, lang === 'en']);
      }
    }
  });

  it('asks before it publishes or deletes, and never writes HTML from data', () => {
    expect(script).toContain("confirm('Kiteszed? Mindenki látja, aki megnyitja a Kimachát.')");
    expect(script).toContain("confirm('Törlöd? '");
    expect(ADMIN_PAGE).not.toContain('innerHTML');
  });

  it('is a script that parses, and the template literal holds no backtick, substitution or backslash', () => {
    expect(() => new Function(script)).not.toThrow();
    const source = fs.readFileSync(path.resolve(__dirname, '../../../cloud/admin.ts'), 'utf8');
    const literal = source.slice(source.indexOf('`<!doctype') + 1, source.lastIndexOf('`'));
    expect(literal).not.toMatch(/`|\$\{|\\/);
  });
});
