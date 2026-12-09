import type { PcicLevel } from '@/data/pcic';

// The shapes of the Speak tab's AI conversation (lib/speech/talk): the material it practises, the model's reply and the turns.
export type TalkFocus = 'words' | 'mistakes' | 'grammar' | 'mixed';
export type TalkItemKind = 'sure' | 'due' | 'hard' | 'mistake' | 'grammar' | 'retry' | 'free';
export interface TalkItem { kind: TalkItemKind; id: string; text: string; gloss?: string; note?: string }
export interface TalkMaterial { sure: TalkItem[]; due: TalkItem[]; hard: TalkItem[]; mistakes: TalkItem[]; grammar: TalkItem[]; tenses: string[]; level: PcicLevel }
export type TalkVerdict = 'ok' | 'fix' | 'unclear' | 'info';
export interface TalkErr { wrong: string; meant: string; correct: string; why: string }
export interface TalkNewWord { word: string; gloss: string }
export interface TalkReply { say: string; verdict: TalkVerdict; done: boolean; newWords: TalkNewWord[]; err?: TalkErr; memo?: string }
export interface TalkTurn { who: 'ai' | 'me'; text: string; at: number; verdict?: TalkVerdict; err?: TalkErr; newWords?: TalkNewWord[]; itemKey?: string; typed?: boolean }
