// The learning minutes per day and section. They live in one game_progress row under a fixed pair key (as the A1 intro card
// switch does, lib/db/core.ts), so there is no schema version and the backup and the cloud state carry them.
import { getDb } from './database';
import type { SectionDay, SectionMinutes, UsageSection } from './usageSections';
import { buildDayRange, localDateString } from './usageStats';

const PAIR = 'app';
const GAME_ID = 'usage-sections';
const ITEM_ID = 'days';
const KEEP_DAYS = 30;

type Days = Record<string, SectionMinutes>;

async function readDays(): Promise<Days> {
  const row = (await getDb().getGameProgressFor(PAIR, GAME_ID)).find((r) => r.itemId === ITEM_ID);
  return typeof row?.data === 'object' && row.data !== null ? (row.data as Days) : {};
}

// One more minute in `section` today; days older than KEEP_DAYS are dropped.
export async function addSectionMinute(section: UsageSection, now: Date = new Date()): Promise<void> {
  const days = await readDays();
  const today = localDateString(now);
  days[today] = { ...days[today], [section]: (days[today]?.[section] ?? 0) + 1 };
  const kept = new Set(buildDayRange(KEEP_DAYS, now));
  await getDb().setGameProgressFor(PAIR, GAME_ID, ITEM_ID, 'saved', Object.fromEntries(Object.entries(days).filter(([date]) => kept.has(date))));
}

// The days of the last `count` that have any minutes, oldest first.
export async function loadSectionDays(count: number, now: Date = new Date()): Promise<SectionDay[]> {
  const days = await readDays();
  return buildDayRange(count, now).flatMap((date): SectionDay[] => (days[date] ? [[date, days[date]]] : []));
}

const CONSENT_ID = 'consent';

// May the minutes per section go to the server? null: the learner has not been asked yet. Joining the leaderboard is a yes, because
// the join form says it; who joined earlier answers on the leaderboard (components/board/SectionsConsent.tsx).
export async function loadSectionsConsent(): Promise<boolean | null> {
  const row = (await getDb().getGameProgressFor(PAIR, GAME_ID)).find((r) => r.itemId === CONSENT_ID);
  return typeof row?.data === 'boolean' ? row.data : null;
}

export async function saveSectionsConsent(yes: boolean): Promise<void> {
  await getDb().setGameProgressFor(PAIR, GAME_ID, CONSENT_ID, 'saved', yes);
}
