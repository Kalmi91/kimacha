import { CHAT_REPLY_PROPS, obj, parseChatReply } from '../reply';
import type { ChatReply } from '../types';
import { BEATS } from './beats';

const str = { type: 'string' } as const;
const SIGNALS = ['asked', 'cheered', 'mocked'] as const;
const CHOICES = ['', ...new Set(BEATS.flatMap((b) => Object.keys(b.options ?? {})))];

// Arnold's answer: the shape of the written chat, and what the learner did with his story.
export const ARNOLD_REPLY_SCHEMA = obj({
  ...CHAT_REPLY_PROPS,
  signals: { type: 'array', items: { type: 'string', enum: [...SIGNALS] } },
  tell: { type: 'boolean' },
  told: { type: 'boolean' },
  choice: { type: 'string', enum: CHOICES },
  advice: str,
});

export function parseArnoldReply(raw: unknown): ChatReply | null {
  const reply = parseChatReply(raw);
  if (!reply) return null;
  const o = (typeof raw === 'string' ? JSON.parse(raw) : raw) as Record<string, unknown>;
  const has = (s: string) => Array.isArray(o.signals) && o.signals.includes(s);
  const text = (v: unknown) => (typeof v === 'string' ? v : '');
  return { ...reply, tell: o.tell === true, move: { asked: has('asked'), cheered: has('cheered'), mocked: has('mocked'), told: o.told === true, choice: text(o.choice), advice: text(o.advice) } };
}
