// One-time "thanks for the feedback" popup: the first time a version that has an entry in data/thanks.json is opened,
// the names of that version and the earlier ones are shown once. Closing stores the entry as seen (lib/onceFlag.ts),
// so the next version with an entry shows it again. The key in data/thanks.json must match the released app.json version.
// An entry from STAYS_FROM on stays up in the later versions too, until it is closed or a newer entry takes its place.
// The names are for earlier testers: both ways out of the onboarding mark the current entry as seen for a new user.
import Constants from 'expo-constants';
import thanks from '@/data/thanks.json';
import { isFlagSet, setFlag } from '@/lib/onceFlag';

export type ThanksEntry = { update: string[]; earlier: string[] };

const ENTRIES = thanks as Record<string, ThanksEntry>;

const STAYS_FROM = '4.2.36';

export const thanksKey = (version: string) => `kimacha.thanksSeen.${version}`;

function compareVersions(a: string, b: string): number {
  const x = a.split('.').map(Number);
  const y = b.split('.').map(Number);
  for (let i = 0; i < Math.max(x.length, y.length); i++) {
    const diff = (x[i] ?? 0) - (y[i] ?? 0);
    if (diff !== 0) return diff;
  }
  return 0;
}

/** The version whose entry is shown in this app version: its own, else the newest earlier one that stays. */
function entryVersion(version: string | undefined): string | null {
  if (!version) return null;
  if (ENTRIES[version]) return version;
  const staying = Object.keys(ENTRIES)
    .filter((v) => compareVersions(v, STAYS_FROM) >= 0 && compareVersions(v, version) < 0)
    .sort(compareVersions);
  return staying[staying.length - 1] ?? null;
}

/** The names to show in this app version, or null when there are none. */
export function thanksFor(version: string | undefined = Constants.expoConfig?.version): ThanksEntry | null {
  const from = entryVersion(version);
  return from ? ENTRIES[from] : null;
}

/** Whether the popup is due in this version: it has names to show and they were not closed before. */
export function thanksDue(version: string | undefined = Constants.expoConfig?.version): boolean {
  const from = entryVersion(version);
  return from !== null && !isFlagSet(thanksKey(from));
}

export function markThanksSeen(version: string | undefined = Constants.expoConfig?.version): void {
  const from = entryVersion(version);
  if (from) setFlag(thanksKey(from));
}
