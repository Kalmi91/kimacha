import { BEATS, STARTS } from '../arnold/beats';
import { parseArnoldReply } from '../arnold/reply';
import { ARNOLD_RULES } from '../arnold/rules';
import { advance, applyMove, newStory, storyLines, storyOpener, talked, type StoryMove, type StoryState } from '../arnold/story';
import { tooHard } from '../level';
import { PERSONS } from '../person';

const day = (n: number) => new Date(2026, 4, 1 + n, 18, 0).getTime();
const none: StoryMove = { asked: false, cheered: false, mocked: false, told: false, choice: '', advice: '' };
const move = (m: Partial<StoryMove>): StoryMove => ({ ...none, ...m });
type Friend = (s: StoryState, n: number) => Partial<StoryMove>;

// Each day the learner opens the chat, writes, and does what `friend` says. Returns the piece open on each day.
function live(days: number[], friend: Friend, seed = 0) {
  let s = newStory(seed, day(days[0]));
  const open: string[] = [];
  for (const n of days) {
    s = talked(advance(s, day(n)), day(n));
    open.push(s.open);
    s = applyMove(s, move(friend(s, n)), day(n));
  }
  return { s, open };
}
const range = (n: number) => Array.from({ length: n }, (_, i) => i);
const pickOf = (i: number): Friend => (s) => ({ told: true, asked: true, cheered: true, choice: Object.keys(BEATS.find((b) => b.id === s.open)?.options ?? {})[i] ?? '' });
const now = (s: StoryState) => storyLines(s).find((l) => l.startsWith('Story now'))!;

it('a friend who asks and cheers every day hears the good news after two weeks, not before', () => {
  const { open } = live(range(30), pickOf(0));
  expect(open.slice(0, 5)).toEqual(['start', 'slow', 'slow+', 'dinner', 'dinner+']);
  expect(open.indexOf('breakup')).toBeGreaterThan(open.indexOf('cinema'));
  expect(open.indexOf('news')).toBeGreaterThanOrEqual(14);
  expect(open.indexOf('news')).toBeLessThanOrEqual(16);
  expect(open.indexOf('openup')).toBeGreaterThan(open.indexOf('news+'));
  expect(new Set(open.filter(Boolean)).size).toBe(open.filter(Boolean).length); // nothing twice
});

it('who never asks hears nothing of the break-up, and his life goes on all the same', () => {
  const { open } = live(range(30), () => ({ told: true }));
  for (const id of ['breakup', 'daniela', 'news']) expect(open).not.toContain(id);
  expect(open).toEqual(expect.arrayContaining(['slow', 'dinner', 'cinema', 'contest', 'client']));
});

it('who asks but never cheers gets another way, without the news', () => {
  const { open } = live(range(40), (s, n) => ({ ...pickOf(0)(s, n), cheered: false }));
  expect(open).toContain('quiet');
  expect(open).not.toContain('news');
});

it('opens at most one piece a day, and days without a message move nothing', () => {
  let s = talked(newStory(1, day(0)), day(0));
  expect(advance(s, day(0) + 3600000).open).toBe('start');
  s = advance(s, day(1));
  expect(s.open).toBe('slow');
  for (const n of range(9)) s = advance(s, day(2 + n));
  expect([s.open, s.days]).toEqual(['slow', 1]);
});

it('the advice decides what happens next, for every option', () => {
  for (const b of BEATS) {
    for (const [id, o] of Object.entries(b.options ?? {})) {
      let s: StoryState = { ...newStory(0, day(0)), open: b.id, openDay: '2026-5-1', days: 1, openDays: 0 };
      s = applyMove(s, move({ told: true, choice: id, advice: 'mi consejo' }), day(0));
      expect(storyLines(s).join('\n')).toContain(`already advised: ${id}`);
      s = advance(s, day(1));
      if (b.hold) expect(storyLines(s).join('\n')).toContain(o.past);
      else {
        expect(s.open).toBe(`${b.id}+`);
        expect(now(s)).toContain(o.after);
      }
      expect(storyLines(s).join('\n')).toContain('mi consejo');
    }
  }
});

it('a question without an answer is dropped after some days, and the story goes on', () => {
  const { open } = live(range(8), () => ({ told: true }));
  expect(open.slice(0, 5)).toEqual(['start', 'slow', 'slow', 'slow', 'dinner']);
});

it('a piece nobody wanted to hear does not hold the others up', () => {
  const { open } = live(range(30), () => ({}));
  expect(new Set(open).size).toBeGreaterThan(3);
});

it('asking and cheering count once a day; mocking takes one back, never below zero', () => {
  let s = newStory(0, day(0));
  for (let i = 0; i < 3; i++) s = applyMove(s, move({ asked: true, cheered: true }), day(0));
  expect([s.asked, s.cheered]).toEqual([1, 1]);
  s = applyMove(applyMove(s, move({ mocked: true }), day(1)), move({ mocked: true }), day(2));
  expect(s.cheered).toBe(0);
  expect(applyMove(s, move({ choice: 'coffee' }), day(3)).choice).toBe(''); // not an option of the open piece
});

it('the model never sees what is still to come', () => {
  const first = storyLines(newStory(0, day(0))).join('\n');
  for (const word of ['Daniela', 'girlfriend', 'cinema', 'pizza']) expect(first).not.toContain(word);
  const { s } = live(range(3), pickOf(0));
  expect(storyLines(s).join('\n')).not.toContain('Daniela');
  expect(ARNOLD_RULES).not.toContain('Daniela');
});

it('each learner begins on an own thread, and the same one stays', () => {
  const starts = range(STARTS.length).map((seed) => now(newStory(seed, day(0))));
  expect(new Set(starts).size).toBe(STARTS.length);
  expect(storyLines(live(range(5), pickOf(0), 2).s).join('\n')).toContain(STARTS[2]);
});

it('his own first messages are short, without ¿ and ¡', () => {
  for (const b of BEATS) if (b.opener) expect({ t: b.opener, r: tooHard(b.opener, 'A2'), m: /[¿¡]/.test(b.opener) }).toEqual({ t: b.opener, r: [], m: false });
  expect(storyOpener(newStory(0, day(0)))).toBeUndefined();
});

it('reads the answer: what the learner did, and nothing when a field is missing', () => {
  const full = parseArnoldReply(JSON.stringify({ say: 'hola', tell: true, signals: ['asked', 'x'], told: true, choice: 'rest', advice: 'descansa' }));
  expect(full).toMatchObject({ tell: true, move: { asked: true, cheered: false, mocked: false, told: true, choice: 'rest', advice: 'descansa' } });
  expect(parseArnoldReply({ say: 'hola' })?.move).toEqual(none);
  expect(parseArnoldReply('{')).toBeNull();
});

it('each person has an own model and an own limit for a longer answer', () => {
  expect([PERSONS.maria.model, PERSONS.maria.tellWords]).toEqual(['fast', 45]);
  expect([PERSONS.arnold.model, PERSONS.arnold.tellWords]).toEqual(['strong', 36]);
});
