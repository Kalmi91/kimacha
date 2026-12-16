// "el" is a verb prefix in the Hungarian lessons, not a form of the card "elem" (battery).
import { buildGlossMap } from '@/lib/games/gloss';
import { huCardOf } from '@/lib/grammar/huLevel';

it.each([['en', 'away, off (verb prefix)'], ['es', 'prefijo verbal: fuera, lejos'], ['de', 'weg, fort (Verbpräfix)']])('"el" means the verb prefix (%s)', (nativeLang, meaning) => {
  expect(buildGlossMap('el', { learnedLang: 'hu', nativeLang, findWord: huCardOf }).get('el')?.native).toBe(meaning);
});
