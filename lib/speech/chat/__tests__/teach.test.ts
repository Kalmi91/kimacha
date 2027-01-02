import { HISTORY } from '../history';
import { CHATTY_WORDS, TELL_WORDS, tooChatty } from '../level';
import { CHAT_RULES } from '../prompt';
import { CHAT_REPLY_SCHEMA, parseChatReply } from '../reply';

const words = (n: number) => Array(n).fill('sí').join(' ');

describe('María teaches when asked', () => {
  it('has a source for every fact, and no fact twice', () => {
    expect(HISTORY.length).toBeGreaterThan(70);
    for (const h of HISTORY) {
      expect(h.source).toMatch(/^https?:\/\/\S+$/);
      expect(h.es.split(/\s+/).length).toBeLessThanOrEqual(25);
    }
    expect(new Set(HISTORY.map((h) => h.es)).size).toBe(HISTORY.length);
  });

  it('gives her every fact, and the rule to tell only true things and only when asked', () => {
    for (const h of HISTORY) expect(CHAT_RULES).toContain(h.es);
    for (const key of ['Only when asked', 'Only true things', 'Never guess a year', 'HISTORY SHE KNOWS']) expect(CHAT_RULES).toContain(key);
  });

  it('lets an asked answer be longer, and a chatty one not', () => {
    expect(tooChatty(words(CHATTY_WORDS))).toEqual([]);
    expect(tooChatty(words(CHATTY_WORDS + 1))).toEqual(['at most 12 words in the whole answer']);
    expect(tooChatty(words(TELL_WORDS), TELL_WORDS)).toEqual([]);
    expect(tooChatty(words(TELL_WORDS + 1), TELL_WORDS)).toHaveLength(1);
  });

  it('reads tell from her answer, and a missing one means a chatty answer', () => {
    expect(CHAT_REPLY_SCHEMA.required).toContain('tell');
    expect(parseChatReply({ say: 'hola', tell: true })?.tell).toBe(true);
    expect(parseChatReply({ say: 'hola', tell: false })?.tell).toBeUndefined();
    expect(parseChatReply({ say: 'hola' })?.tell).toBeUndefined();
  });
});
