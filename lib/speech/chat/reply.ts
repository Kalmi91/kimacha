import { sayLines } from './level';
import type { ChatFix, ChatReply, ChatWord } from './types';

const str = { type: 'string' } as const;
export const obj = <P extends Record<string, unknown>>(properties: P) => ({ type: 'object', additionalProperties: false, required: Object.keys(properties), properties }) as const;

// The JSON schema of her answer (no length limits here: parseChatReply trims them).
export const CHAT_REPLY_PROPS = {
  say: str,
  tell: { type: 'boolean' },
  fix: { anyOf: [obj({ wrong: str, right: str, why: str }), { type: 'null' }] },
  words: { type: 'array', items: obj({ word: str, gloss: str }) },
  facts: { type: 'array', items: str },
  memo: str,
  ahead: { type: 'array', items: str },
} as const;
export const CHAT_REPLY_SCHEMA = obj(CHAT_REPLY_PROPS);

export const CHAT_CAPS = { say: 400, field: 120, words: 3, facts: 2, memo: 300, ahead: 3, aheadChars: 90 } as const;

const filled = (v: unknown): v is string => typeof v === 'string' && v.trim().length > 0;
const cut = (v: string, n: number) => v.trim().slice(0, n);
const texts = (v: unknown, n: number, len: number): string[] => (Array.isArray(v) ? v.filter(filled).slice(0, n).map((x) => cut(x, len)) : []);

// null = wrong shape (the caller retries once). Only `say` is required; everything else is trimmed or left empty.
export function parseChatReply(raw: unknown): ChatReply | null {
  let data: unknown = raw;
  if (typeof raw === 'string') {
    try {
      data = JSON.parse(raw);
    } catch {
      return null;
    }
  }
  if (typeof data !== 'object' || data === null) return null;
  const o = data as Record<string, unknown>;
  if (!filled(o.say)) return null;
  const words: ChatWord[] = [];
  if (Array.isArray(o.words)) {
    for (const w of o.words) {
      const x = w as Record<string, unknown> | null;
      if (x && filled(x.word) && filled(x.gloss)) words.push({ word: cut(x.word, CHAT_CAPS.field), gloss: cut(x.gloss, CHAT_CAPS.field) });
    }
  }
  const reply: ChatReply = {
    say: cut(sayLines(o.say).join('\n'), CHAT_CAPS.say),
    words: words.slice(0, CHAT_CAPS.words),
    facts: texts(o.facts, CHAT_CAPS.facts, CHAT_CAPS.field),
    memo: typeof o.memo === 'string' ? cut(o.memo, CHAT_CAPS.memo) : '',
    ahead: texts(o.ahead, CHAT_CAPS.ahead, CHAT_CAPS.aheadChars),
  };
  if (o.tell === true) reply.tell = true;
  const f = o.fix as Record<string, unknown> | null | undefined;
  if (f && filled(f.wrong) && filled(f.right)) {
    const fix: ChatFix = { wrong: cut(f.wrong, CHAT_CAPS.field), right: cut(f.right, CHAT_CAPS.field), why: typeof f.why === 'string' ? cut(f.why, CHAT_CAPS.field) : '' };
    reply.fix = fix;
  }
  return reply;
}
