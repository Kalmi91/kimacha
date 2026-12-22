// Crash reports (POST /api/crash), the parts without storage: the app (lib/crashReport.ts) sends the errors of its local log, with
// nothing about the learner or the device. The Worker keeps one row per distinct error and version, with a count (worker.ts).
export const CRASH_EVENTS = ['js-error', 'js-fatal', 'unhandled-rejection', 'render-error', 'process-exit'] as const;
export const CRASH_PLATFORMS = ['web', 'android'] as const;
export const CRASH_MESSAGE_MAX = 500;
export const CRASH_STACK_MAX = 2000;
export const CRASH_RETENTION_DAYS = 90; // a row nobody has hit for this long is deleted
export const CRASH_MAX_ROWS = 300; // the row seen the longest ago makes room for a new one
export const CRASH_MAX_NEW_PER_DAY = 50; // distinct new errors per UTC day; beyond it a new one is dropped (answer stays 200)
// All reports per UTC day, same. A report reads up to about 600 rows here, and the plan's daily limit is shared with sign-in and saving: keep it low.
export const CRASH_MAX_REPORTS_PER_DAY = 500;
export const CRASH_MAX_BODY_BYTES = 16_000;
export const CRASH_MAX_NOTICES_PER_DAY = 5; // rows written into the feedback sheet per UTC day

export type Crash = { event: (typeof CRASH_EVENTS)[number]; platform: (typeof CRASH_PLATFORMS)[number]; version: string; message: string; stack: string };

/** The report of a request body, texts cut to their limits, or null (-> bad_input). */
export function parseCrash(body: unknown): Crash | null {
  if (typeof body !== 'object' || body === null || Array.isArray(body)) return null;
  const raw = body as Record<string, unknown>;
  const event = CRASH_EVENTS.find((e) => e === raw.event);
  const platform = CRASH_PLATFORMS.find((p) => p === raw.platform);
  if (!event || !platform || typeof raw.message !== 'string' || typeof raw.stack !== 'string') return null;
  // the app's build tag (lib/appBuild.ts), e.g. "v4.2.36 (161)"
  const version = typeof raw.version === 'string' && /^v[\d.]{1,20}( \(\d{1,9}\))?$/.test(raw.version) ? raw.version : 'v?';
  return { event, platform, version, message: raw.message.trim().slice(0, CRASH_MESSAGE_MAX), stack: raw.stack.trim().slice(0, CRASH_STACK_MAX) };
}

/** What makes two reports the same error: version, platform, kind, the message without its numbers (memory use, ids) and the first code line. */
export function crashSig(c: Crash): string {
  return [c.version, c.platform, c.event, c.message.replace(/\d+/g, '0').slice(0, 200), c.stack.split('\n')[0].trim().slice(0, 200)].join('|');
}

/** Whether the app went down or lost its screen; the other kinds are only listed on /admin. */
export function isAppDown(c: Crash): boolean {
  return c.event === 'render-error' || c.event === 'js-fatal' || c.event === 'process-exit';
}

/** The feedback sheet row of a crash, in the fields of components/FeedbackModal.tsx. The leading tag also keeps the text from reading as a formula. */
export function crashNotice(c: Crash, now: Date) {
  return {
    timestamp: now.toISOString(),
    level: '-',
    languagePair: '-',
    currentCard: `${c.version} · crash · ${c.platform}`,
    feedbackText: `[crash] ${c.event}: ${c.message}${c.stack ? `\n${c.stack}` : ''}`,
    appVersion: c.version,
  };
}
