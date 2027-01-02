// Where learners get stuck (POST /api/steps, sent by lib/steps.ts), the parts without storage. Two layers: counts from everyone,
// stored only as sums per month, and the trail of a learner who said yes, under a random code.
export const STEP_PLACES = ['screen', 'words', 'grammar', 'sentences', 'listening', 'exam'] as const;
export const STEP_PLATFORMS = ['web', 'android'] as const;
export const STEPS_BODY_MAX_BYTES = 100_000;
export const STEPS_MAX_COUNTS = 250; // rows of one request
export const STEPS_MAX_TRAIL = 300; // steps of one request
// Written rows per UTC day, all requests together. The plan gives 100 000 a day and sign-in and saving live on the same; beyond it the answer
// is 503 and the apps keep their steps for later.
export const STEPS_MAX_WRITES_PER_DAY = 20_000;
export const STEPS_KEEP_MONTHS = 6;
export const TRAIL_KEEP_DAYS = 90;
const ITEM_MAX = 60;

export type StepCount = { place: string; item: string; good: number; bad: number; left: number };
export type StepsReport = {
  platform: (typeof STEP_PLATFORMS)[number];
  use: { first: boolean; week: boolean; month: boolean } | null;
  counts: StepCount[];
  trail: { code: string; steps: unknown[] } | null;
};

const isItem = (v: unknown): v is string => typeof v === 'string' && v.length > 0 && v.length <= ITEM_MAX && !/[\u0000-\u001f\u007f]/.test(v);
const isPlace = (v: unknown): v is string => STEP_PLACES.some((p) => p === v);
const isCount = (v: unknown, min = 0): v is number => Number.isInteger(v) && (v as number) >= min && (v as number) <= 1000;

export const parseCode = (v: unknown): string | null => (typeof v === 'string' && /^[a-z2-9]{8}$/.test(v) ? v : null);

/** The report of a request body, or null (-> bad_input). A wrong row is left out, the rest counts. `now` is epoch ms. */
export function parseSteps(body: unknown, now: number): StepsReport | null {
  if (typeof body !== 'object' || body === null || Array.isArray(body)) return null;
  const raw = body as Record<string, unknown>;
  const platform = STEP_PLATFORMS.find((p) => p === raw.platform);
  if (!platform || !Array.isArray(raw.counts)) return null;
  const counts = raw.counts.slice(0, STEPS_MAX_COUNTS).flatMap((row): StepCount[] => {
    if (!Array.isArray(row)) return [];
    const [place, item, good, bad, left] = row as unknown[];
    return isPlace(place) && isItem(item) && isCount(good) && isCount(bad) && isCount(left, -1000) ? [{ place, item, good, bad, left }] : [];
  });
  const use = raw.use as Record<string, unknown> | null | undefined;
  const sent = raw.trail as Record<string, unknown> | null | undefined;
  const code = parseCode(sent?.code);
  const second = now / 1000;
  const steps = code && Array.isArray(sent?.steps)
    ? sent.steps.slice(0, STEPS_MAX_TRAIL).filter((step) => {
        if (!Array.isArray(step) || step.length !== 4) return false;
        const [at, place, item, what] = step as unknown[];
        return Number.isInteger(at) && (at as number) > second - TRAIL_KEEP_DAYS * 86_400 && (at as number) < second + 86_400 && isPlace(place) && isItem(item) && /^[orwlb]$/.test(String(what));
      })
    : [];
  return {
    platform,
    use: use && typeof use === 'object' ? { first: use.first === true, week: use.week === true, month: use.month === true } : null,
    counts,
    trail: code && steps.length ? { code, steps } : null,
  };
}

export type StepUseRow = { day: string; platform: string; people: number; week: number; month: number; first: number };
export type StepUse = { platform: string; today: number; week: number; month: number; all: number };

/** Devices per platform: used today, this week (from Monday), this month, and ever seen. `today` is the UTC day. */
export function toStepUse(rows: StepUseRow[], today: string): StepUse[] {
  const ms = Date.parse(today);
  const monday = new Date(ms - ((new Date(ms).getUTCDay() + 6) % 7) * 86_400_000).toISOString().slice(0, 10);
  const sum = (list: StepUseRow[], of: 'people' | 'week' | 'month' | 'first') => list.reduce((n, r) => n + r[of], 0);
  return STEP_PLATFORMS.map((platform) => {
    const own = rows.filter((r) => r.platform === platform);
    return {
      platform,
      today: sum(own.filter((r) => r.day === today), 'people'),
      week: sum(own.filter((r) => r.day >= monday), 'week'),
      month: sum(own.filter((r) => r.day.slice(0, 7) === today.slice(0, 7)), 'month'),
      all: sum(own, 'first'),
    };
  });
}

/** The month `back` months before the one of `day`, as YYYY-MM. */
export function monthBefore(day: string, back: number): string {
  const [year, month] = day.split('-').map(Number);
  return new Date(Date.UTC(year, month - 1 - back, 1)).toISOString().slice(0, 7);
}
