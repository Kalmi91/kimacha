import { pcicItemsForLevel, setPcicTarget, PCIC_LEVELS } from '@/data/pcic';

import { ARNOLD_OPENERS } from '../arnold/openers';
import { tooHard } from '../level';
import { OPENERS, dayAt, firstOpener, planAhead } from '../openers';
import type { OpenerGroup } from '../types';

const fold = (s: string) => s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
const words = (s: string): string[] => fold(s).match(/[a-zñ]+/g) ?? [];
// function words and common irregular forms the deck prefix cannot find
const IRREGULAR = words(
  'es son soy eres era estoy estas esta iba fue hay ha has habrias hago haces haria harias hariamos dice dicen dirias puedo puedes quiero quiere quieren quieres tengo tiene tienes voy vas va viene supe sabes se soñe duele duermo duermes duerme perdi pierdes veces devuelvo llueve piensas digo eras veo debe pidio puse creo mio mis me te ti al le les lo los la las el un una unos unas su sus tu tus yo ella y o a de en con sin por para que como cuando donde adonde si no ya mas muy poco mucho maria juan',
);

// The forms a deck word can take and still be the same word: gender, plural, and a regular verb ending.
function forms(w: string): string[] {
  const one = w.replace(/s$/, '');
  const stem = w.replace(/(amos|emos|imos|an|en|as|es|o|a|e)$/, '');
  return [w, one, w.replace(/es$/, ''), one.replace(/a$/, 'o'), `${stem}ar`, `${stem}er`, `${stem}ir`];
}

function taught(level: OpenerGroup): (w: string) => boolean {
  setPcicTarget('es', 'en');
  const upTo = PCIC_LEVELS.slice(0, PCIC_LEVELS.indexOf(level) + 1);
  const deck = upTo.flatMap((l) => pcicItemsForLevel(l)).flatMap((i) => words(i.es ?? ''));
  const prefixes = new Set(deck.map((w) => w.slice(0, 5)));
  const whole = new Set(deck);
  return (w) => IRREGULAR.includes(w) || prefixes.has(w.slice(0, 5)) || forms(w).some((f) => whole.has(f));
}

describe.each(['A1', 'A2', 'B1'] as OpenerGroup[])('the openers of %s', (group) => {
  it('are 14, within the level limits', () => {
    expect(OPENERS[group]).toHaveLength(14);
    expect(new Set(OPENERS[group]).size).toBe(14);
    for (const text of OPENERS[group]) expect({ text, reasons: tooHard(text, group) }).toEqual({ text, reasons: [] });
  });

  it('use only words the app teaches up to the level', () => {
    const known = taught(group);
    const unknown = OPENERS[group].flatMap((t) => words(t)).filter((w) => !known(w));
    expect([...new Set(unknown)].join(" ")).toEqual("");
  });
});

describe.each(['A1', 'A2', 'B1'] as OpenerGroup[])("Arnold's openers of %s", (group) => {
  it('are 14, within the level limits, without ¿ and ¡, with words the app teaches', () => {
    expect(new Set(ARNOLD_OPENERS[group]).size).toBe(14);
    for (const text of ARNOLD_OPENERS[group]) expect({ text, reasons: tooHard(text, group), marks: /[¿¡]/.test(text) }).toEqual({ text, reasons: [], marks: false });
    const known = taught(group);
    const own = words('arnold del vi comí prefieres rompí quería dio'); // his name, and irregular forms of taught verbs
    expect([...new Set(ARNOLD_OPENERS[group].flatMap((t) => words(t)).filter((w) => !known(w) && !own.includes(w)))].join(' ')).toEqual('');
  });
});

describe('the plan of the next days', () => {
  const now = new Date(2026, 4, 1, 18, 0).getTime();

  it('is 14 days at 10:00 from the next day: her messages first, then openers', () => {
    const { ahead } = planAhead(['uno', 'dos', 'tres'], 'A1', [], now);
    expect(ahead).toHaveLength(14);
    expect(ahead[0]).toEqual({ at: new Date(2026, 4, 2, 10, 0).getTime(), text: 'uno' });
    expect(ahead[3]).toEqual({ at: dayAt(now, 4), text: OPENERS.A1[0], opener: 'A1:0' });
    expect(new Set(ahead.map((a) => a.text)).size).toBe(14);
  });

  it('brings a used opener back only after all 14 were used', () => {
    expect(firstOpener('A1', ['A1:0'], now).opener).toBe('A1:1');
    expect(planAhead([], 'A1', ['A1:0'], now).ahead[13].opener).toBe('A1:0');
    const all = OPENERS.A1.map((_, i) => `A1:${i}`);
    expect(planAhead([], 'A1', [...all, 'A2:0'], now).used).toEqual(['A2:0']);
  });
});
