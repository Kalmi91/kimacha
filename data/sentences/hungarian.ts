// The sentences and talks for learners of Hungarian (A1 and A2, then B1): the Hungarian text, its English and its Spanish (lib/sentenceSet.ts).
// Web twin: hungarian.web.ts (a content pack, so they stay out of the entry bundle).
import grow from './grow-hu.json';
import growB1 from './grow-hu-b1.json';
import talks from './talks-hu.json';
import talksB1 from './talks-hu-b1.json';

export type HuRow = [hu: string, en: string, es: string];
export interface HuTalk {
  id: string;
  level: string;
  title: [en: string, es: string];
  turns: { who: 'ana' | 'me'; lines: HuRow[] }[];
}
export interface HuData {
  grow: Record<string, HuRow[]>;
  talks: HuTalk[];
}

export const hungarianData = (): HuData => ({ grow: { ...grow, ...growB1 }, talks: [...talks, ...talksB1] }) as unknown as HuData;
