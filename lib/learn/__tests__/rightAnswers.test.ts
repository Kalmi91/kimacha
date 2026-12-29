// Every right answer to a word card counts, in all twelve pairs: the same word written another way is accepted, another right
// word or form gets a free second try, and a wrong word stays wrong. On the real decks.
import { PCIC_LEVELS, pcicItemsForLevel, setPcicTarget, type PcicItem, type PcicTarget } from '@/data/pcic';
import senses from '@/data/wordHintSenses.json';
import synonyms from '@/data/wordSynonyms.json';
import { pcicAlternatives, suggestedGrade } from '@/lib/pcicMatch';
import { wordIn } from '@/lib/pcicItemText';
import { meaningsOf } from '@/lib/wordMeanings';
import { isRightTranslation, rightButOther } from '../otherCardWord';
import { gradeCardAnswer, gradeWordAnswer } from '../wordAnswer';

const LANGS = ['es', 'en', 'hu', 'de'] as const;
const deck = (source: PcicTarget, target: PcicTarget) => {
  setPcicTarget(target, source);
  return PCIC_LEVELS.flatMap((level) => pcicItemsForLevel(level));
};
const card = (source: PcicTarget, target: PcicTarget, prompt: string, answer: string) => {
  const found = deck(source, target).find((i) => meaningsOf(wordIn(i, source), source).includes(prompt.toLowerCase()) && wordIn(i, target) === answer);
  if (!found) throw new Error(`no card ${prompt} -> ${answer}`);
  return found;
};
const accepted = (typed: string, answer: string, target: PcicTarget, pos?: PcicItem['pos']) => suggestedGrade(gradeWordAnswer(typed, answer, true, target, pos)) === 'good';

describe('the same word written another right way', () => {
  it.each([
    ['reveal', 'to reveal', 'verb'], ['to wake up', 'wake up', 'verb'], ['the dog', 'dog', 'noun'], ['a dog', 'dog', 'noun'], ['sun', 'the sun', 'noun'],
    ['colour', 'color', 'noun'], ['neighbourhood', 'neighborhood', 'noun'], ['organise', 'to organize', 'verb'], ['grey', 'gray', 'adj'],
    ["I'm fine", 'I am fine', 'phrase'], ['cannot', "can't", 'verb'], ['do not worry', "don't worry", 'phrase'], ['part time job', 'part-time job', 'noun'],
    ['tshirt', 't-shirt', 'noun'],
  ] as const)('en: %s for %s', (typed, answer, pos) => expect(accepted(typed, answer, 'en', pos)).toBe(true));

  it.each([
    ['to work', 'work', 'noun'], ['the work', 'to work', 'verb'], ['the happy', 'happy', 'adj'], ['apple', 'an apple', 'noun'], ['John is', "John's", 'phrase'],
    ['works', 'to work', 'verb'], ['flor', 'flour', 'noun'], ['the', 'the', 'noun'],
  ] as const)('en: %s for %s only when it is the word itself', (typed, answer, pos) => expect(accepted(typed, answer, 'en', pos)).toBe(typed === answer));

  it('hu: the article may be there or missing, but a wrong one is an error', () => {
    expect(accepted('a kutya', 'kutya', 'hu', 'noun')).toBe(true);
    expect(accepted('esernyő', 'az esernyő', 'hu', 'noun')).toBe(true);
    expect(accepted('az kutya', 'kutya', 'hu', 'noun')).toBe(false);
    expect(accepted('a esernyő', 'az esernyő', 'hu', 'noun')).toBe(false);
    expect(accepted('a szép', 'szép', 'hu', 'adj')).toBe(false);
  });

  it('es: the indefinite article shows the gender too; a missing or wrong article is an error', () => {
    expect(accepted('un perro', 'el perro', 'es', 'noun')).toBe(true);
    expect(accepted('un agua', 'el agua', 'es', 'noun')).toBe(true);
    expect(accepted('una agua', 'el agua', 'es', 'noun')).toBe(true);
    expect(accepted('una perro', 'el perro', 'es', 'noun')).toBe(false);
    expect(accepted('un casa', 'la casa', 'es', 'noun')).toBe(false);
    expect(accepted('perro', 'el perro', 'es', 'noun')).toBe(false);
  });

  it('de: the article stays the thing asked', () => {
    expect(accepted('Hund', 'der Hund', 'de', 'noun')).toBe(false);
    expect(accepted('die Hund', 'der Hund', 'de', 'noun')).toBe(false);
  });
});

it('takes the listed other names of a thing', () => {
  for (const [source, target, prompt, answer, typed] of [
    ['de', 'en', 'das Auto', 'car', 'automobile'], ['en', 'es', 'potato', 'la papa', 'la patata'], ['en', 'hu', 'potato', 'a krumpli', 'burgonya'],
    ['en', 'de', 'Saturday', 'der Samstag', 'der Sonnabend'],
  ] as const) {
    const grade = gradeCardAnswer(typed, card(source, target, prompt, answer), true, target);
    expect([typed, grade.match, grade.best]).toEqual([typed, 'exact', answer]);
  }
});

it('another right word or form gets a second try', () => {
  const other = (source: PcicTarget, target: PcicTarget, prompt: string, answer: string, typed: string) =>
    rightButOther(typed, card(source, target, prompt, answer), source, target, true);
  expect(other('hu', 'es', 'nehéz', 'duro', 'difícil')).toEqual({ word: 'difícil', form: false });
  expect(other('hu', 'es', 'fáradt', 'cansado', 'cansada')).toEqual({ word: 'cansada', form: true });
  expect(other('hu', 'es', 'fogorvos', 'el dentista', 'la dentista')).toEqual({ word: 'la dentista', form: true });
  expect(other('en', 'de', 'doctor', 'der Arzt / der Doktor', 'die Ärztin')).toEqual({ word: 'die Ärztin', form: true });
  expect(other('en', 'de', 'dog', 'der Hund', 'die Hund')).toBeNull();
});

it('a hint sentence decides between the senses of the prompt', () => {
  const es = deck('en', 'es');
  const byId = (items: PcicItem[], id: string) => items.find((i) => i.id === id)!;
  expect(rightButOther('estar', byId(es, 'o11'), 'en', 'es', true)).toBeNull();
  expect(rightButOther('tocar', byId(es, 'o227'), 'en', 'es', true)).toBeNull();
  expect(rightButOther('la piedra', byId(es, 'o5071'), 'en', 'es', true)).toEqual({ word: 'la piedra', form: false });
  const en = deck('es', 'en');
  expect(rightButOther('doll', byId(en, 'e10748'), 'es', 'en', true)).toBeNull();
  expect(rightButOther('look for', byId(en, 'e10000'), 'es', 'en', true)).toEqual({ word: 'to look for', form: false });
});

it('a missing accent of the own word stays an error with strict accents on', () => {
  const donde = deck('en', 'es').find((i) => i.id === 'o91')!;
  expect(rightButOther('donde', donde, 'en', 'es', true)).toBeNull();
});

it('the hand-written lists name real cards', () => {
  const ids = new Set(LANGS.flatMap((target) => deck(target === 'en' ? 'es' : 'en', target).map((i) => i.id)));
  const listed = [...Object.keys(synonyms), ...Object.keys(senses.ruledOut), ...Object.keys(senses.fitting)];
  expect(listed.filter((id) => !ids.has(id))).toEqual([]);
});

const pairs = LANGS.flatMap((source) => LANGS.filter((target) => target !== source).map((target) => [source, target] as const));

it.each(pairs)('%s -> %s: a word of a card with the same prompt is never a plain miss', (source, target) => {
  const items = deck(source, target).filter((i) => i.kind !== 'sentence' && !i.hint);
  const groups = new Map<string, PcicItem[]>();
  for (const item of items) for (const m of meaningsOf(wordIn(item, source), source)) groups.set(m, [...(groups.get(m) ?? []), item]);
  const misses: string[] = [];
  let n = 0;
  for (const [meaning, group] of groups) {
    for (const asked of group) {
      for (const other of group) {
        if (other.id === asked.id || n++ % 7 !== 0) continue; // every seventh: the whole deck takes minutes
        const typed = pcicAlternatives(wordIn(other, target)!)[0];
        if (!isRightTranslation(typed, asked, source, target, false)) misses.push(`${meaning}: ${asked.id} ${wordIn(asked, target)} <- ${typed}`);
      }
    }
  }
  expect(misses).toEqual([]);
}, 60000);

it.each(pairs)('%s -> %s: a word with another meaning stays wrong', (source, target) => {
  const items = deck(source, target).filter((i) => i.kind !== 'sentence');
  const letThrough: string[] = [];
  for (let i = 0; i < items.length; i += 60) {
    const asked = items[i];
    const other = items[(i + 1777) % items.length];
    const typed = pcicAlternatives(wordIn(other, target)!)[0];
    if (isRightTranslation(typed, asked, source, target, false)) letThrough.push(`${wordIn(asked, source)} [${wordIn(asked, target)}] <- ${typed}`);
  }
  expect(letThrough).toEqual([]);
}, 60000);
