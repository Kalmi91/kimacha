import type { TalkModelChoice } from '@/lib/speech/talk/config';

import { ARNOLD_OPENERS } from './arnold/openers';
import { ARNOLD_REPLY_SCHEMA, parseArnoldReply } from './arnold/reply';
import { ARNOLD_RULES } from './arnold/rules';
import { TELL_WORDS } from './level';
import { OPENERS } from './openers';
import { CHAT_RULES } from './prompt';
import { CHAT_REPLY_SCHEMA, parseChatReply } from './reply';
import type { ChatReply, OpenerGroup, PersonId } from './types';

// Who the learner writes with. María is the first; each has an own thread, own notes and an own notice (store.ts).
export interface ChatPerson {
  id: PersonId;
  name: string;
  /** The model that writes the answers: each person has an own one. */
  model: TalkModelChoice;
  rules: string;
  openers: Record<OpenerGroup, readonly string[]>;
  schema: object;
  parse: (raw: unknown) => ChatReply | null;
  voice: 'f' | 'm';
  /** Words in an answer that tells something the learner asked about (`tell`); without it every answer is short. */
  tellWords?: number;
  /** Sends the daily notification, and knows what was said in the spoken talk. */
  daily: boolean;
  /** Has a life that goes on with the learner (arnold/story.ts). */
  story: boolean;
}

export const PERSONS: Record<PersonId, ChatPerson> = {
  maria: { id: 'maria', name: 'María', model: 'fast', rules: CHAT_RULES, openers: OPENERS, schema: CHAT_REPLY_SCHEMA, parse: parseChatReply, voice: 'f', tellWords: TELL_WORDS, daily: true, story: false },
  arnold: { id: 'arnold', name: 'Arnold', model: 'strong', rules: ARNOLD_RULES, openers: ARNOLD_OPENERS, schema: ARNOLD_REPLY_SCHEMA, parse: parseArnoldReply, voice: 'm', tellWords: 36, daily: false, story: true },
};
