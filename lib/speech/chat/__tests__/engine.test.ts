import { buildSystem } from '@/lib/speech/talk/prompt';
import type { TalkMaterial } from '@/lib/speech/talk/types';

import { MAX_WORDS, tooHard } from '../level';
import { dayAt } from '../openers';
import { CHAT_RULES, buildChatMessages, buildChatSystem } from '../prompt';
import { parseChatReply } from '../reply';
import { CHAT_LIMITS, addFacts, addMine, applyChatReply, firstMessage, materialize, newChat, replan, unanswered as unansweredAfter, unreadLine } from '../session';
import type { ChatContext, ChatReply } from '../types';

const reply = (o: Partial<ChatReply> = {}): ChatReply => ({ say: '¿Qué tal?', words: [], facts: [], memo: 'memo', ahead: ['a', 'b', 'c'], ...o });
const NOW = new Date(2026, 4, 1, 18, 0).getTime();

describe('her answer', () => {
  it('is trimmed and capped', () => {
    const r = parseChatReply(JSON.stringify({ say: ' Hola ', fix: { wrong: 'yo es', right: 'yo soy', why: 'ser' }, words: Array(5).fill({ word: 'w', gloss: 'g' }), facts: ['a', 'b', 'c'], memo: 'm'.repeat(400), ahead: ['x'.repeat(120), 'y'] }))!;
    expect([r.say, r.words.length, r.facts.length, r.memo.length, r.ahead[0].length]).toEqual(['Hola', 3, 2, 300, 90]);
    expect(r.fix?.right).toBe('yo soy');
  });

  it('needs only say: a missing or short ahead is no error', () => {
    expect(parseChatReply({ say: 'Hola', fix: null })).toEqual({ say: 'Hola', words: [], facts: [], memo: '', ahead: [] });
    expect(parseChatReply({ memo: 'x' })).toBeNull();
    expect(parseChatReply('not json')).toBeNull();
  });
});

describe('the level check', () => {
  const long = (n: number) => `${Array(n).fill('sí').join(' ')}?`;
  it('allows the limit of each level and not one word more', () => {
    for (const level of ['A1', 'A2', 'B1', 'B2'] as const) {
      expect(tooHard(long(MAX_WORDS[level]), level)).toEqual([]);
      expect(tooHard(long(MAX_WORDS[level] + 1), level)).toHaveLength(1);
    }
  });
  it('counts the sentences and the questions, and needs none', () => {
    expect(tooHard('Uno. Dos. ¿Tres?', 'A1')).toEqual([]);
    expect(tooHard('Uno. Dos. Tres. ¿Cuatro?', 'A1')).toHaveLength(1);
    expect(tooHard('¿Uno? ¿Dos?', 'A1')).toHaveLength(1);
    expect(tooHard('Uno.', 'A1')).toEqual([]);
  });
});

describe('the prompt', () => {
  const ctx: ChatContext = { level: 'A2', uiLang: 'hu', tenses: ['pretérito'], sure: ['gato = macska'], words: ['perro'], mistakes: [{ wrong: 'yo es', right: 'yo soy', why: '' }], facts: ['Tiene un gato'], memo: 'El gato.', talkMemo: 'Los tacos.' };

  it('carries every rule', () => {
    for (const key of ['history teacher', 'taco stand', 'asked whether she is a real person', 'vosotros', 'writes in another language', 'asks to speak that language', 'never in two answers in a row', 'React first', 'Never ask again', 'never ignored', 'Do not turn the talk into a story', 'not a drill', 'at most one mistake', 'accents', 'Never invent a memory', 'tired', 'politics', 'emergency number', 'passwords', 'never guilt']) {
      expect(CHAT_RULES).toContain(key);
    }
  });

  it('puts the fixed rules first and the chat lines second', () => {
    const [rules, chat] = buildChatSystem(ctx);
    expect(rules.text).toBe(CHAT_RULES);
    for (const key of ['A2', '12 words', 'hu', 'pretérito', 'gato = macska', 'perro', 'yo es -> yo soy', 'Tiene un gato', 'El gato.', 'Los tacos.']) expect(chat.text).toContain(key);
  });

  it('sends the last 40 turns, the first from the learner, neighbours joined', () => {
    const msgs = buildChatMessages([{ who: 'ai', text: 'a', at: 1 }, { who: 'ai', text: 'b', at: 2 }, { who: 'me', text: 'c', at: 3 }]);
    expect(msgs.map((m) => m.role)).toEqual(['user', 'assistant', 'user']);
    expect(msgs[1].content).toBe('a\nb');
    const many = buildChatMessages(Array.from({ length: 60 }, (_, i) => ({ who: (i % 2 ? 'ai' : 'me') as 'ai' | 'me', text: `${i}`, at: i })));
    expect(many).toHaveLength(40);
    expect(many[0].content).toBe('20');
  });

  it('leaves the spoken prompt as it was, and adds the shared lines when given', () => {
    const material: TalkMaterial = { sure: [], due: [], hard: [], mistakes: [], grammar: [], tenses: [], level: 'A1' };
    expect(buildSystem(material, null, 'en', [])).toEqual(buildSystem(material, null, 'en'));
    expect(buildSystem(material, null, 'en', ['Facts about the learner: x.'])[1].text).toBe(`${buildSystem(material, null, 'en')[1].text}\nFacts about the learner: x.`);
  });
});

describe('the thread', () => {
  it('turns the passed messages into her turns once, all of them', () => {
    const planned = replan(newChat(), 'A1', NOW, ['uno', 'dos', 'tres']);
    const later = materialize(planned, dayAt(NOW, 5));
    expect(later.turns.map((x) => x.text).slice(0, 3)).toEqual(['uno', 'dos', 'tres']);
    expect(later.turns).toHaveLength(5);
    expect(later.used).toEqual(['A1:0', 'A1:1']);
    expect(materialize(later, dayAt(NOW, 5))).toBe(later);
  });

  it('keeps her waiting messages when it is planned again without new ones', () => {
    const planned = replan(newChat(), 'A1', NOW, ['uno', 'dos']);
    expect(replan(planned, 'A1', dayAt(NOW, 1)).ahead.slice(0, 2).map((a) => [a.text, a.opener ?? ''])).toEqual([['dos', ''], [expect.any(String), expect.stringMatching(/^A1:/)]]);
  });

  it('shows the first opener once', () => {
    const one = firstMessage(newChat(), { at: NOW, text: 'Hola', opener: 'A1:0' }, NOW);
    expect(firstMessage(one, { at: NOW, text: 'Otra' }, NOW)).toBe(one);
    expect(one.used).toEqual(['A1:0']);
  });

  it('adds the answer, the mistake, the memo and a new plan, at most 80 turns', () => {
    let s = newChat();
    for (let i = 0; i < 50; i++) s = applyChatReply(addMine(s, `m${i}`, NOW + i), reply({ fix: { wrong: `w${i}`, right: `r${i}`, why: '' } }), 'A1', NOW + i);
    expect(s.turns).toHaveLength(CHAT_LIMITS.turns);
    expect(s.mistakes).toHaveLength(CHAT_LIMITS.mistakes);
    expect(s.memo).toBe('memo');
    expect(s.ahead.slice(0, 3).map((a) => a.text)).toEqual(['a', 'b', 'c']);
    expect(unansweredAfter(s)).toBe(false);
    expect(unansweredAfter(addMine(s, 'x', NOW))).toBe(true);
    expect(unreadLine(s, NOW + 100)).toBeNull();
    expect(unreadLine(s, dayAt(NOW + 50, 2))).toBe('b');
  });

  it('keeps 40 facts of 120 characters, without near-duplicates, the oldest out', () => {
    expect(addFacts(['Tiene un gato negro.'], ['tiene un gato negro', 'Tiene un gato', 'Vive en Pécs'])).toEqual(['Tiene un gato negro.', 'Vive en Pécs']);
    const many = addFacts([], Array.from({ length: 45 }, (_, i) => `dato ${i} número ${i}`));
    expect(many).toHaveLength(40);
    expect(many[0]).toBe('dato 5 número 5');
    expect(addFacts([], ['x'.repeat(200)])[0]).toHaveLength(120);
  });
});
