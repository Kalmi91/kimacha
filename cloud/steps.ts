// Where learners get stuck (POST /api/steps, sent by lib/steps.ts), the parts without storage. Two layers: counts from everyone,
// stored only as sums per week, language pair and level, and the trail of a learner who said yes, under a random code.
export const STEP_PLACES = ['words', 'grammar', 'sentences', 'listening', 'exam'] as const;
export const STEP_PLATFORMS = ['web', 'android'] as const;
export const STEPS_BODY_MAX_BYTES = 200_000;
export const STEPS_MAX_ROWS = 200; // tasks, and screens, of one request
export const STEPS_MAX_TRAIL = 300; // steps of one request
// Written rows per UTC day, all requests together. The plan gives 100 000 a day and sign-in and saving live on the same; beyond it the answer
// is 503 and the apps keep their steps for later.
export const STEPS_MAX_WRITES_PER_DAY = 20_000;
export const STEPS_KEEP_WEEKS = 26;
export const TRAIL_KEEP_DAYS = 90;
const ITEM_MAX = 80;
const TEXT_MAX = 140;
const WRONG_MAX = 60;
const MAX_WRONGS = 10; // different wrong answers of one task in one request

export const TASK_FIELDS = ['good', 'bad', 'quits', 'helped', 'secs', 'timed'] as const;
export const SCREEN_FIELDS = ['opened', 'started', 'finished', 'answers', 'quits'] as const;
type Counts<F extends string> = Record<F, number>;
export type StepTask = { who: string; place: string; item: string; text: string; wrongs: [string, number][] } & Counts<(typeof TASK_FIELDS)[number]>;
export type StepScreen = { who: string; item: string; text: string } & Counts<(typeof SCREEN_FIELDS)[number]>;
export type StepsReport = {
  platform: (typeof STEP_PLATFORMS)[number];
  version: string;
  use: { first: boolean; week: boolean; month: boolean } | null;
  tasks: StepTask[];
  screens: StepScreen[];
  trail: { code: string; who: string; steps: unknown[] } | null;
};

const isText = (v: unknown, max: number): v is string => typeof v === 'string' && v.length <= max && !/[\u0000-\u001f\u007f]/.test(v);
const isItem = (v: unknown): v is string => isText(v, ITEM_MAX) && v.length > 0;
const isPlace = (v: unknown): v is string => STEP_PLACES.some((p) => p === v);
// leaving that turned out to be a short break comes as a minus one
const isCount = (v: unknown, field = ''): v is number => Number.isInteger(v) && (v as number) >= (field === 'quits' ? -1000 : 0) && (v as number) <= 50_000;
/** Language pair and level, "hu-es A1"; anything else counts without them. */
const parseWho = (v: unknown): string => (typeof v === 'string' && /^(en|es|hu|de)-(en|es|hu|de) (A1|A2|B1|B2|C1|C2)$/.test(v) ? v : '');

export const parseCode = (v: unknown): string | null => (typeof v === 'string' && /^[a-z2-9]{8}$/.test(v) ? v : null);

function countsOf<F extends string>(row: Record<string, unknown>, fields: readonly F[]): Counts<F> | null {
  return fields.every((f) => isCount(row[f], f)) ? (Object.fromEntries(fields.map((f) => [f, row[f]])) as Counts<F>) : null;
}

const rowsOf = (v: unknown): Record<string, unknown>[] => (Array.isArray(v) ? v.slice(0, STEPS_MAX_ROWS).filter((r) => typeof r === 'object' && r !== null) : []);

/** The report of a request body, or null (-> bad_input). A wrong row is left out, the rest counts. `now` is epoch ms. */
export function parseSteps(body: unknown, now: number): StepsReport | null {
  if (typeof body !== 'object' || body === null || Array.isArray(body)) return null;
  const raw = body as Record<string, unknown>;
  const platform = STEP_PLATFORMS.find((p) => p === raw.platform);
  if (!platform || !Array.isArray(raw.tasks) || !Array.isArray(raw.screens)) return null;
  const tasks = rowsOf(raw.tasks).flatMap((row): StepTask[] => {
    const counts = countsOf(row, TASK_FIELDS);
    if (!counts || !isPlace(row.place) || !isItem(row.item) || !isText(row.text, TEXT_MAX)) return [];
    const wrongs = Object.entries(typeof row.wrongs === 'object' && row.wrongs !== null ? row.wrongs : {});
    return [{ who: parseWho(row.who), place: row.place, item: row.item, text: row.text, ...counts, wrongs: wrongs.filter((w): w is [string, number] => w[0] !== '' && isText(w[0], WRONG_MAX) && isCount(w[1]) && w[1] > 0).slice(0, MAX_WRONGS) }];
  });
  const screens = rowsOf(raw.screens).flatMap((row): StepScreen[] => {
    const counts = countsOf(row, SCREEN_FIELDS);
    return counts && isItem(row.item) && isText(row.text, TEXT_MAX) ? [{ who: parseWho(row.who), item: row.item, text: row.text, ...counts }] : [];
  });
  const use = raw.use as Record<string, unknown> | null | undefined;
  const sent = raw.trail as Record<string, unknown> | null | undefined;
  const code = parseCode(sent?.code);
  const second = now / 1000;
  const steps = code && Array.isArray(sent?.steps)
    ? sent.steps.slice(0, STEPS_MAX_TRAIL).filter((step) => {
        if (!Array.isArray(step) || step.length < 4 || step.length > 5) return false;
        const [at, place, item, what, wrong] = step as unknown[];
        const inTime = Number.isInteger(at) && (at as number) > second - TRAIL_KEEP_DAYS * 86_400 && (at as number) < second + 86_400;
        return inTime && (place === 'screen' || isPlace(place)) && isItem(item) && /^[orwhflb]$/.test(String(what)) && (wrong === undefined || isText(wrong, WRONG_MAX));
      })
    : [];
  return {
    platform,
    // the app's build tag (lib/appBuild.ts), e.g. "v4.2.36 (161)"
    version: typeof raw.version === 'string' && /^v[\d.]{1,20}( \(\d{1,9}\))?$/.test(raw.version) ? raw.version : 'v?',
    use: use && typeof use === 'object' ? { first: use.first === true, week: use.week === true, month: use.month === true } : null,
    tasks,
    screens,
    trail: code && steps.length ? { code, who: parseWho(sent?.who), steps } : null,
  };
}

export type StepUseRow = { day: string; platform: string; people: number; week: number; month: number; first: number };
export type StepUse = { platform: string; today: number; week: number; month: number; all: number };

const dayBefore = (day: string, back: number): string => new Date(Date.parse(day) - back * 86_400_000).toISOString().slice(0, 10);

/** The Monday of the week of `day`, `back` weeks earlier. */
export const weekStart = (day: string, back = 0): string => dayBefore(day, ((new Date(day).getUTCDay() + 6) % 7) + back * 7);

/** Devices per platform: used today, this week (from Monday), this month, and ever seen. `today` is the UTC day. */
export function toStepUse(rows: StepUseRow[], today: string): StepUse[] {
  const monday = weekStart(today);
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

/** What to look at first: tasks that often go wrong, weighed by how many answers they got, so one unlucky try is no fault of the task. */
export type TaskRow = { platform: string; who: string; place: string; item: string; text: string; before: number | null; wrong: string | null; wrongCount: number | null } & Counts<(typeof TASK_FIELDS)[number]>;
const FIRST_MIN_ANSWERS = 5;
/** Kálmán, 2027-01-02: about four easy tasks to one hard one, so one wrong answer in five is fine. */
const GOAL_WRONG = 0.2;
export function fixFirst(rows: TaskRow[], max = 10): TaskRow[] {
  const over = (r: TaskRow) => r.bad - (r.good + r.bad) * GOAL_WRONG; // wrong answers beyond what the goal allows
  return rows.filter((r) => r.good + r.bad >= FIRST_MIN_ANSWERS && over(r) > 0).sort((a, b) => over(b) - over(a)).slice(0, max);
}
