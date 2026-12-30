import { buildSystem } from '@/lib/speech/talk/prompt';
import type { TalkMaterial } from '@/lib/speech/talk/types';

import { tooChatty } from '../level';
import { OPENERS } from '../openers';
import { CHAT_RULES, buildChatMessages, buildChatSystem } from '../prompt';
import { freshTopic, newChat } from '../session';
import type { ChatContext, ChatState, ChatTurn } from '../types';

const H = 3600000;
const T0 = new Date(2026, 4, 1, 10, 0).getTime();
const ai = (text: string, at: number): ChatTurn => ({ who: 'ai', text, at });
const me = (text: string, at: number): ChatTurn => ({ who: 'me', text, at });
const chat = (...turns: ChatTurn[]): ChatState => ({ ...newChat(), turns });
const old = [ai('¿Te gusta el queso?', T0), me('sí', T0 + 1000), ai('a mí también', T0 + 2000)];

describe('a new chat has a new topic', () => {
  it('sends only the chat of now: from her own message after a pause, even when it is answered hours later', () => {
    const msgs = buildChatMessages([...old, ai('perdí mi paraguas', T0 + 24 * H), me('qué pasó?', T0 + 36 * H)]);
    expect(msgs.map((m) => m.content)).toEqual([expect.any(String), 'perdí mi paraguas', 'qué pasó?']);
  });

  it('starts at the learner when they write first after a pause', () => {
    expect(buildChatMessages([...old, me('hola', T0 + 9 * H)])).toEqual([{ role: 'user', content: 'hola' }]);
  });

  it('keeps going inside one chat, also an answer that came after a retry', () => {
    expect(buildChatMessages([...old, me('y tú?', T0 + H)]).at(-1)?.content).toBe('y tú?');
    expect(buildChatMessages([...old, me('y tú?', T0 + H)])).toHaveLength(5);
    expect(buildChatMessages([ai('hola', T0), me('hola', T0 + 9 * H)])).toHaveLength(3);
  });

  it('opens a new topic after a pause when none of her messages came, and only once', () => {
    const next = freshTopic(chat(...old), 'A1', T0 + 9 * H);
    expect(next.turns).toHaveLength(4);
    expect(next.turns[3].text).toBe(OPENERS.A1[0]);
    expect(freshTopic(next, 'A1', T0 + 20 * H)).toBe(next);
  });

  it('adds none right away, over a waiting message of hers, or over an unanswered one of the learner', () => {
    const now = chat(...old);
    expect(freshTopic(now, 'A1', T0 + H)).toBe(now);
    const waiting = chat(...old, ai('llueve', T0 + 24 * H));
    expect(freshTopic(waiting, 'A1', T0 + 36 * H)).toBe(waiting);
    const mine = chat(...old, me('hola', T0 + 3000));
    expect(freshTopic(mine, 'A1', T0 + 36 * H)).toBe(mine);
  });
});

describe('she types like a person on a phone', () => {
  it('her old ¿ and ¡ do not go back to the model, the learner keeps theirs', () => {
    const msgs = buildChatMessages([ai('¡Hola! ¿Qué tal?', T0), me('¿y tú?', T0 + 1000)]);
    expect(msgs.slice(1).map((m) => m.content)).toEqual(['Hola! Qué tal?', '¿y tú?']);
  });

  it('no opener has ¿, ¡, an exclamation mark, a capital or a full stop at the end', () => {
    for (const text of Object.values(OPENERS).flat()) expect(text).toMatch(/^[a-zñáéíóú][^¿¡!]*[^.!]$|^[a-zñáéíóú][^¿¡!]*\.\.\.$/);
  });

  it('says so in the rules, and holds the memos back', () => {
    for (const key of ['NEVER ¿ and NEVER ¡', 'Never open with them', 'brand-new topic']) expect(CHAT_RULES).toContain(key);
    const ctx: ChatContext = { level: 'A2', uiLang: 'hu', tenses: [], sure: [], words: [], mistakes: [], facts: [], memo: 'x', talkMemo: 'y' };
    expect(buildChatSystem(ctx)[1].text.match(/never bring it up yourself/g)).toHaveLength(2);
  });

  it('a long answer is too much', () => {
    expect(tooChatty('uy\nlo dejé en el micro')).toEqual([]);
    expect(tooChatty(Array(19).fill('sí').join(' '))).toHaveLength(1);
  });
});

it('the spoken talk does not open with the last one', () => {
  const material: TalkMaterial = { sure: [], due: [], hard: [], mistakes: [], grammar: [], tenses: [], level: 'A1' };
  expect(buildSystem(material, { memo: 'Los tacos.' }, 'en')[1].text).toContain('never open with it');
});
