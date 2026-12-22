// The pure forum rules of cloud/logic.ts.
import { isReservedNick, parseForumId, parseForumKind, parseForumNick, parseForumNumber, parseForumPage, parseForumTitle, parseForumBody, forumAddress } from '../../../cloud/logic';

describe('forum rules', () => {
  it('takes a nick as typed, trimmed; the key ignores case, accents and punctuation', () => {
    expect(parseForumNick({ nick: '  Árvíz  Tűrő_1 ' })).toEqual({ nick: 'Árvíz Tűrő_1', key: 'arvizturo1' });
    expect(parseForumNick({ nick: 'a.n-n a' })!.key).toBe(parseForumNick({ nick: 'ÁNNA' })!.key);
  });

  it.each<[string, unknown]>([
    ['not text', 5],
    ['too short', 'a'],
    ['too long', 'x'.repeat(25)],
    ['a symbol', 'anna!'],
    ['an emoji', 'anna😀'],
    ['a zero width space', 'an​na'],
    ['a right-to-left mark', '‮anna'],
    ['an invisible letter', 'anㅤna'],
    ['no letter or digit', '._-'],
  ])('refuses a nick that is %s', (_name, nick) => {
    expect(parseForumNick({ nick })).toBeNull();
  });

  it.each(['Kimacha', 'Kimácha', 'K.i.m.a.c.h.a', 'k i m a c h a', 'ADMIN ', 'ádmin_2', 'The KimAcha team', 'ｋｉｍａｃｈａ', 'Kımacha', 'KİMACHA', 'Kálmán', 'KALMAN_1', 'Mode.rator'])(
    'reserves %s',
    (nick) => {
      expect(isReservedNick(nick)).toBe(true);
    },
  );

  it('leaves other names free', () => {
    expect(['Kalmanka', 'moderators', 'Anna', 'Kima'].filter(isReservedNick)).toEqual([]);
  });

  it('counts a text after NFC and trim, and allows newline and tab only', () => {
    expect(parseForumBody('  á\r\nb\tc  ')).toBe('á\nb\tc');
    expect(parseForumTitle('  ab ')).toBeNull();
    expect(parseForumTitle('abc')).toBe('abc');
    expect(parseForumTitle('a\u2028c')).toBeNull();
    for (const bad of ['a\u0000b', 'a\u001bb', 'a\rb', 'a\u007fb', 'a\u0085b']) expect(parseForumBody(bad)).toBeNull();
    expect(parseForumBody(5)).toBeNull();
  });

  it('names an address: IPv4 as it is, IPv6 by its first 64 bits, a mapped IPv4 as IPv4', () => {
    expect(['1.2.3.4', '2001:DB8::1', '::1', 'fe80::1%eth0', '::ffff:10.0.0.1', '', 'junk:'].map(forumAddress)).toEqual(['1.2.3.4', '2001:db8:0:0', '0:0:0:0', 'fe80:0:0:0', '10.0.0.1', '', 'junk:']);
  });

  it('takes only plain non-negative integers as ids and pages', () => {
    expect([parseForumNumber('0'), parseForumNumber('12'), parseForumPage(null), parseForumPage('3'), parseForumId(7)]).toEqual([0, 12, 0, 3, 7]);
    for (const bad of [null, '', '-1', '1.5', '01', '1e3', ' 1', 'abc', '9'.repeat(30)]) expect(parseForumNumber(bad)).toBeNull();
    for (const bad of ['', '-1', 'x', String(Number.MAX_SAFE_INTEGER)]) expect(parseForumPage(bad)).toBeNull();
    for (const bad of ['1', -1, 1.5, NaN, null, undefined]) expect(parseForumId(bad)).toBeNull();
    expect([parseForumKind('topic'), parseForumKind('post'), parseForumKind('users')]).toEqual(['topic', 'post', null]);
  });
});
