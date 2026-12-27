// User feedback 2026-12-27 (grammar:por-para:lesson): "Why por, why para?" showed one tile for three uses of para. Now a sentence with
// para offers four uses of para (por: four of por), so the learner tells the uses of one word apart.
import { resolveA2, type A2PickItem } from '../a2Practice';

const PARA = ['goal', 'person', 'use', 'deadline', 'place', 'opinion'];
const POR = ['cause', 'through', 'means', 'price', 'time', 'agent'];

const practice = resolveA2('por-para')!;
const items = practice.exercises.find((e) => e.id === 'pick')!.items as unknown as Extract<A2PickItem, { sentence: string }>[];

it('every item offers four different uses of the word in its sentence', () => {
  for (const item of items) {
    const uses = /\[para\]/i.test(item.sentence) ? PARA : POR;
    expect([item.id, new Set(item.options).size, item.options!.every((o) => uses.includes(o))]).toEqual([item.id, 4, true]);
  }
});

it('every use has a name in each language and at least three sentences', () => {
  expect(Object.keys(practice.a2!.reasons!)).toEqual([...PARA, ...POR]);
  for (const [key, name] of Object.entries(practice.a2!.reasons!)) {
    expect([key, name.en, name.hu, name.de].every(Boolean)).toBe(true);
    expect([key, items.filter((i) => i.options![0] === key).length >= 3]).toEqual([key, true]);
  }
});
