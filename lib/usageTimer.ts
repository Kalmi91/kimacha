import { AppState, type AppStateStatus } from 'react-native';
import { getDb } from './database';
import type { UsageSection } from './usageSections';
import { addSectionMinute } from './usageSectionsDb';
import { isDailyMilestone } from './usageMilestones';
import { localDateString } from './usageStats';

// Active-usage timer backing the "+1 min woooow" toast + the stats tab.
//
// A second only counts toward the running minute while the app is in the
// foreground (AppState === 'active') AND the user interacted within the last
// IDLE_TIMEOUT_MS (noteInteraction()). Going idle, or backgrounding the app, 
// pauses accrual, but never discards the partial progress already banked
// toward the current minute: it just sits in `activeSeconds` until interaction
// (and foreground) resume, then keeps counting from where it left off. Once
// 60 active seconds accrue, one full minute is persisted (db.addUsageMinute())
// and every onActiveMinute() subscriber fires (the root layout uses this to
// pop the toast).
// The one exception is listening: what the player really played counts on its own (addListenedSeconds), with the phone locked too.

const IDLE_TIMEOUT_MS = 30_000;
const TICK_MS = 1000;
const MINUTE_SECONDS = 60;

// milestone celebrations on top of the per-minute toast.
// `session` counts the active minutes of THIS app run (a restart starts over),
// `daily` reads the persisted day total, so its crossing (previous total was
// one lower) can only happen once per calendar day even across restarts.
// Past the first hour the daily milestone repeats every 15 minutes, see
// lib/usageMilestones.ts.
type UsageMilestone = { scope: 'session' | 'daily'; minutes: number };
const SESSION_MILESTONES = [30];

// Midnight case: if the learner is playing right as the day turns over, the app should
// show the daily stat and congratulate. The tick loop is already running
// while the learner plays, so it is also the thing that can notice the calendar
// day turning over under them; it then reports the FINISHED day's totals.
type DayRollover = { date: string; minutes: number; words: number };

type Listener = () => void;
type MilestoneListener = (milestone: UsageMilestone) => void;
type DayRolloverListener = (rollover: DayRollover) => void;

let running = false;
let intervalId: ReturnType<typeof setInterval> | null = null;
let appStateSub: { remove: () => void } | null = null;
let appState: AppStateStatus = 'active';
let lastInteractionAt = 0;
let lastSection: UsageSection = 'other'; // where the last counted touch was; a full minute goes to it
let lastTickAt = 0; // the last second counted from touches
let activeSeconds = 0; // partial progress toward the next full minute (0-59)
let sessionMinutes = 0; // full active minutes accrued in this app run
let currentDay: string | null = null; // local calendar day the ticks belong to

const listeners = new Set<Listener>();
const milestoneListeners = new Set<MilestoneListener>();
const dayRolloverListeners = new Set<DayRolloverListener>();

function isCountingNow(): boolean {
  if (appState !== 'active') return false;
  if (lastInteractionAt === 0) return false;
  return Date.now() - lastInteractionAt <= IDLE_TIMEOUT_MS;
}

function startInterval() {
  if (intervalId) return;
  intervalId = setInterval(tick, TICK_MS);
}

function stopInterval() {
  if (!intervalId) return;
  clearInterval(intervalId);
  intervalId = null;
}

function tick() {
  if (!isCountingNow()) return;
  checkDayRollover();
  lastTickAt = Date.now();
  count(1, lastSection);
}

/** `seconds` more of learning. The messages of a full minute wait for nobody: with the app in the background there are none. */
function count(seconds: number, section: UsageSection): void {
  activeSeconds += seconds;
  while (activeSeconds >= MINUTE_SECONDS) {
    activeSeconds -= MINUTE_SECONDS;
    sessionMinutes += 1;
    const seen = appState === 'active';
    getDb()
      .addUsageMinute()
      .then(todayMinutes => {
        if (seen && typeof todayMinutes === 'number' && isDailyMilestone(todayMinutes)) {
          emitMilestone({ scope: 'daily', minutes: todayMinutes });
        }
      })
      .catch(() => {
        // a failed write skips the daily milestone check of this minute
      });
    addSectionMinute(section).catch(() => {
      // a failed write only loses this minute's section
    });
    if (!seen) continue;
    for (const listener of listeners) {
      try {
        listener();
      } catch {
        // a failing listener must not stop the others or the tick
      }
    }
    // After the plain minute: both use the one toast and the later message stays, so the other order hid the milestone.
    if (SESSION_MILESTONES.includes(sessionMinutes)) {
      emitMilestone({ scope: 'session', minutes: sessionMinutes });
    }
  }
}

function emitMilestone(milestone: UsageMilestone) {
  for (const listener of milestoneListeners) {
    try {
      listener(milestone);
    } catch {
      // a failing listener must not stop the others or the tick
    }
  }
}

// the first counted second of a new calendar day closes the previous one.
// The very first tick of an app run only adopts today's date (nothing rolled
// over, the learner just started), so a restart never fakes a celebration.
function checkDayRollover() {
  const today = localDateString();
  if (currentDay === null) {
    currentDay = today;
    return;
  }
  if (currentDay === today) return;
  const finished = currentDay;
  currentDay = today;
  sessionMinutes = 0; // the new day starts its own session milestones
  getDb()
    .getDayStats(finished)
    .then(({ minutes, words }) => {
      for (const listener of dayRolloverListeners) {
        try {
          listener({ date: finished, minutes, words });
        } catch {
          // a failing listener must not stop the others or the tick
        }
      }
    })
    .catch(() => {
      // a failed read skips the day-rollover message
    });
}

// Backgrounding stops the tick loop (no point polling while suspended); it
// does NOT touch `activeSeconds`, so whatever was banked before going to the
// background survives and resumes counting once the app + interaction are
// both active again, nothing to "flush", pausing already keeps it safe.
function handleAppStateChange(next: AppStateStatus) {
  appState = next;
  if (next !== 'active') {
    stopInterval();
  } else if (running) {
    startInterval();
  }
}

export function startUsageTimer(): void {
  if (running) return;
  running = true;
  appState = (AppState.currentState as AppStateStatus) || 'active';
  appStateSub = AppState.addEventListener('change', handleAppStateChange);
  if (appState === 'active') startInterval();
}

export function stopUsageTimer(): void {
  running = false;
  stopInterval();
  appStateSub?.remove();
  appStateSub = null;
}

export function noteInteraction(section: UsageSection = 'other'): void {
  lastSection = section;
  lastInteractionAt = Date.now();
}

/**
 * The seconds a recording has just played, up to now (lib/listening/player.ts). They count without a touch and with the screen locked
 * (Kálmán 2027-01-02); what the touches counted already in the same time is left out.
 */
export function addListenedSeconds(seconds: number): void {
  const uncounted = (Date.now() - lastTickAt) / 1000 - (running && isCountingNow() ? TICK_MS / 1000 : 0);
  const own = Math.min(seconds, uncounted);
  if (own > 0) count(own, 'listening');
}

export function onActiveMinute(callback: Listener): () => void {
  listeners.add(callback);
  return () => listeners.delete(callback);
}

// fires when a session (30 min) or daily (30/60 min) milestone is reached.
export function onUsageMilestone(callback: MilestoneListener): () => void {
  milestoneListeners.add(callback);
  return () => milestoneListeners.delete(callback);
}

// fires once when the local calendar day turns over mid-play, carrying
// the finished day's totals.
export function onDayRollover(callback: DayRolloverListener): () => void {
  dayRolloverListeners.add(callback);
  return () => dayRolloverListeners.delete(callback);
}

// Test-only: resets all module-level state between test cases. Not used by app code.
export function __resetForTests(): void {
  stopUsageTimer();
  appState = 'active';
  lastInteractionAt = 0;
  lastSection = 'other';
  activeSeconds = 0;
  lastTickAt = 0;
  sessionMinutes = 0;
  currentDay = null;
  listeners.clear();
  milestoneListeners.clear();
  dayRolloverListeners.clear();
}
