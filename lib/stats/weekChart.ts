// The "Last 7 days" chart (components/stats/WeekChart.tsx): the minutes of a day by source, and which form and colours a look gets.
import type { SkinMode } from '@/constants/Skins';
import type { SkinState } from '@/lib/useSkin';
import { hasSpeaking } from '@/lib/speech/stories';
import type { PcicTarget } from '@/data/pcic';
import type { SectionDay } from '@/lib/usageSections';

export const SOURCES = ['words', 'grammar', 'sentences', 'listening', 'speaking'] as const;
export type Source = (typeof SOURCES)[number];

/** `parts`: minutes in the order of SOURCES. `other`: practice, exams, the minutes from before the sources were counted, and those of a
 *  source the target language does not have (the learner changed the language that day). */
export type ChartDay = { date: string; total: number; parts: number[]; other: number };

export function chartDays(days: readonly { date: string; minutes: number }[], sections: readonly SectionDay[], target: PcicTarget): ChartDay[] {
  const shown = sourcesFor(target);
  const byDate = new Map(sections);
  return days.map(({ date, minutes }) => {
    const all = SOURCES.map((source) => byDate.get(date)?.[source] ?? 0);
    const sum = (list: number[]) => list.reduce((a, b) => a + b, 0);
    const parts = all.map((n, i) => (shown.includes(SOURCES[i]) ? n : 0));
    const total = Math.max(minutes, sum(all));
    return { date, total, parts, other: total - sum(parts) };
  });
}

/** What a target language has at all: only these can be "missed". Every language has the Listening tab (audiobooks). */
export const sourcesFor = (target: PcicTarget): Source[] =>
  SOURCES.filter((source) => source !== 'speaking' || hasSpeaking(target));

export type ChartForm = 'bars' | 'bricks' | 'bubbles' | 'garden' | 'jars' | 'rings';
type Look = NonNullable<SkinState['skin']['look']>;

// One form per look; every other skin has the bars. The colours follow the order of SOURCES.
const FORMS: Record<Look, { form: ChartForm; light: string[]; dark: string[] }> = {
  night: { form: 'bubbles', light: ['#F61ACE', '#19CAE0', '#9A30FF', '#8ECC0D', '#E76F0B'], dark: ['#FF2BD6', '#00E5FF', '#9F46FF', '#A1E70E', '#FF7A00'] },
  line: { form: 'rings', light: ['#7530E4', '#E0AE00', '#E63980', '#F67331', '#2079F0'], dark: ['#8A4DFF', '#FFB703', '#E63980', '#FF7B3A', '#007AD1'] },
  sweet: { form: 'jars', light: ['#F174B3', '#E6B12D', '#9F83F1', '#6BCDA2', '#54B5FF'], dark: ['#FF7BAC', '#F7C143', '#9F83F1', '#67DEC8', '#54B5FF'] },
  radio: { form: 'bars', light: ['#D9402B', '#EAB120', '#A8447F', '#91A237', '#2D9BA4'], dark: ['#D9402B', '#F2B92E', '#B3559A', '#91A237', '#38A3AC'] },
  race: { form: 'bricks', light: ['#E5383B', '#FFD60A', '#2F80ED', '#2DC653', '#0E1116'], dark: ['#E5383B', '#FFD60A', '#2F80ED', '#2DC653', '#FFFFFF'] },
  folk: { form: 'garden', light: ['#E8384F', '#FFF3E0', '#3FA37A', '#FF9DB0', '#F6B93B'], dark: ['#E8384F', '#FFF3E0', '#3FA37A', '#FF9DB0', '#F6B93B'] },
};
const PLAIN = ['#1090FC', '#F97316', '#01CD80', '#EC4899', '#8454ED'];

export const chartLook = (look: Look | undefined, mode: SkinMode): { form: ChartForm; colors: string[] } =>
  look ? { form: FORMS[look].form, colors: FORMS[look][mode] } : { form: 'bars', colors: PLAIN };

/** The bubble of the longest time in the 7 days. */
export const BUBBLE = 28;
/** The surface of a bubble goes with the time: half the minutes, half the paint (Kálmán 2026-12-31). A minute can still be seen. Whole, even
 *  sizes: with others the circles came out as eggs. */
export const bubbleSize = (minutes: number, longest: number): number => Math.max(4, 2 * Math.round((BUBBLE / 2) * Math.sqrt(minutes / longest)));
