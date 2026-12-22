// Sends the new errors of the local log (lib/appLog) to the Kimacha server (cloud/crash.ts), so the maintainer hears about a crash
// nobody writes about. Goes out: build, web or android, kind, message and code lines, as the log keeps them (lib/appLogFormat.ts
// strips the dynamic values). Nothing about the learner or the device. The Google Play build and a development build send nothing.
import { Platform } from 'react-native';
import { appLog } from './appLog';
import type { AppLogEntry } from './appLogFormat';
import { IS_PLAY_BUILD } from './buildFlavor';
import { NATIVE_BASE_URL } from './cloud/origin';

// One error thrown on every frame must not become a stream of requests: each is sent once per app start, this many at most of
// those that took the app down and as many of the rest, and after a failed request there is a pause.
const MAX_PER_START = 10;
const RETRY_MS = 60_000;
// Offline, autoplay refused, a browser extension: the browser reports these as errors, the app did nothing wrong.
const NOISE = /ResizeObserver loop|^Script error\.?$|Failed to fetch|NetworkError|Load failed|Network request failed|AbortError|aborted|play\(\)|user gesture|didn't interact/i;
// Of the ways Android ends a process only these are the app's fault (lib/appLogFormat.ts EXIT_REASONS): crash, crash-native, anr, initialization-failure.
const CRASH_EXIT = /^reason=[4-7] /;

const sent = new Set<string>();
const count = { down: 0, other: 0 };
const fatals = new Set<number>(); // times of the js-fatal entries seen since the start
let retryAt = 0;
let running = false;
let again = false;

function worthSending({ event, message, stack }: AppLogEntry): boolean {
  if (event === 'process-exit') return CRASH_EXIT.test(message);
  if (event === 'render-error' || event === 'js-fatal') return true;
  return !NOISE.test(message) && !stack.includes('-extension://');
}

/** Throws when it has to be tried again later; a report the server will never take (400, 413) counts as done. */
async function post({ event, version, message, stack }: AppLogEntry): Promise<void> {
  const res = await fetch((Platform.OS === 'web' ? '' : NATIVE_BASE_URL) + '/api/crash', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ event, version, platform: Platform.OS, message, stack }),
    keepalive: true, // the learner may close the broken page at once
  });
  if (!res.ok && res.status !== 400 && res.status !== 413) throw new Error(`crash report: ${res.status}`);
}

async function sendUnsent(): Promise<void> {
  const unsent = appLog.unsent();
  for (const { entry } of unsent) if (entry.event === 'js-fatal') fatals.add(entry.timestamp);
  for (const { id, entry } of unsent) {
    const key = [entry.event, entry.message, entry.stack].join('|');
    const kind = entry.event === 'js-error' || entry.event === 'unhandled-rejection' ? 'other' : 'down';
    // Android also reports the end of a process that a fatal JS error closed: one crash, one report.
    const echo = entry.event === 'process-exit' && entry.message.startsWith('reason=4 ') && [...fatals].some(t => Math.abs(entry.timestamp - t) < 10_000);
    if (worthSending(entry) && !echo && !sent.has(key) && count[kind] < MAX_PER_START) {
      await post(entry);
      sent.add(key);
      count[kind] += 1;
    }
    appLog.markSent(id);
  }
}

/** Never throws and never logs: a failure here must not feed itself. What could not go out stays in the log for the next call. */
export async function sendCrashReports(): Promise<void> {
  if (IS_PLAY_BUILD || __DEV__ || Date.now() < retryAt) return;
  if (running) {
    again = true;
    return;
  }
  running = true;
  try {
    do {
      again = false;
      await sendUnsent();
    } while (again);
  } catch {
    retryAt = Date.now() + RETRY_MS; // offline, the server is down, or the log cannot be read
  } finally {
    running = false;
  }
}
