import type { PcicLevel } from '@/data/pcic';

import type { StoryMove, StoryState } from './arnold/story';

/** Who the learner writes with (person.ts). */
export type PersonId = 'maria' | 'arnold';

// The shapes of the written chat with María (lib/speech/chat): her answer, the thread and what is planned for the next days.
export interface ChatWord { word: string; gloss: string }
export interface ChatFix { wrong: string; right: string; why: string }
export interface ChatReply { say: string; fix?: ChatFix; words: ChatWord[]; facts: string[]; memo: string; ahead: string[]; tell?: boolean; move?: StoryMove }
export interface ChatTurn { who: 'ai' | 'me'; text: string; at: number; fix?: ChatFix; words?: ChatWord[] }
/** A message planned for a later day: exactly what the phone shows. `opener` marks a handwritten one (`A1:3`). */
export interface ChatAhead { at: number; text: string; opener?: string }
export type OpenerGroup = 'A1' | 'A2' | 'B1';
export interface ChatSent { talkId: string; part: number; sentAt: number }
export interface ChatState {
  v: 1;
  turns: ChatTurn[];
  mistakes: ChatFix[];
  memo: string;
  ahead: ChatAhead[];
  used: string[];
  seenAt: number;
  sent: ChatSent;
  /** The life of a person who has one (arnold/story.ts). */
  story?: StoryState;
}
export interface ChatContext {
  level: PcicLevel;
  uiLang: string;
  tenses: string[];
  sure: string[];
  words: string[];
  mistakes: ChatFix[];
  facts: string[];
  memo: string;
  talkMemo: string;
  /** The person's own rules (María's by default) and the lines of their story. */
  rules?: string;
  story?: string[];
}
