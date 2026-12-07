// The exam speak task takes what the Speak tab's judge (matchSpoken) takes, on top of the word-by-word rule.
import { speakVerdict } from '../speakJudge';

const ok = (typed: string, expected: string, lang = 'es', strictAccents = false) =>
  speakVerdict(typed, expected, { strictAccents, targetLang: lang }).correct;

describe('speakVerdict, Spanish', () => {
  it('digits count as number words', () => {
    expect(ok('tengo 28 años', 'Tengo veintiocho años.')).toBe(true);
  });
  it('extra words are fine', () => {
    expect(ok('me gusta mucho el café', 'Me gusta el café.')).toBe(true);
  });
  it('"uno" matches "un"', () => {
    expect(ok('tengo uno hermano', 'Tengo un hermano.')).toBe(true);
  });
  it('a changed word, a missing word and an added "no" stay wrong', () => {
    expect(ok('bebo en casa', 'Como en casa.')).toBe(false);
    expect(ok('me gusta café', 'Me gusta el café.')).toBe(false);
    expect(ok('no me gusta el café', 'Me gusta el café.')).toBe(false);
  });
  it('accents: ON keeps a missing accent wrong, OFF accepts it', () => {
    expect(ok('me gusta el cafe', 'Me gusta el café.', 'es', true)).toBe(false);
    expect(ok('me gusta el cafe', 'Me gusta el café.', 'es', false)).toBe(true);
    expect(ok('me gusta mucho el cafe', 'Me gusta el café.', 'es', true)).toBe(false);
  });
});

describe('speakVerdict, German', () => {
  it('an extra word is fine, a changed word is wrong', () => {
    expect(ok('ich trinke sehr gern Kaffee', 'Ich trinke Kaffee.', 'de')).toBe(true);
    expect(ok('ich esse Kaffee', 'Ich trinke Kaffee.', 'de')).toBe(false);
  });
});

describe('speakVerdict, other targets', () => {
  it('English keeps the old word-by-word rule', () => {
    expect(ok('I really eat at home', 'I eat at home.', 'en')).toBe(false);
  });
});
