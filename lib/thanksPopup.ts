// One-time "thanks for the feedback" popup: the first time a version that has an entry in data/thanks.json is opened,
// the names of that version and the earlier ones are shown once. Closing stores the version as seen (lib/onceFlag.ts),
// so the next version with an entry shows it again. The key in data/thanks.json must match the released app.json version.
import Constants from 'expo-constants';
import thanks from '@/data/thanks.json';
import { isFlagSet, setFlag } from '@/lib/onceFlag';

export type ThanksEntry = { update: string[]; earlier: string[] };

const ENTRIES = thanks as Record<string, ThanksEntry>;

export const thanksKey = (version: string) => `kimacha.thanksSeen.${version}`;

/** The names of this app version, or null when the version has no entry. */
export function thanksFor(version: string | undefined = Constants.expoConfig?.version): ThanksEntry | null {
  return version && ENTRIES[version] ? ENTRIES[version] : null;
}

/** Whether the popup is due for this version: it has an entry and was not closed before. */
export function thanksDue(version: string | undefined = Constants.expoConfig?.version): boolean {
  return !!version && thanksFor(version) !== null && !isFlagSet(thanksKey(version));
}

export function markThanksSeen(version: string | undefined = Constants.expoConfig?.version): void {
  if (version) setFlag(thanksKey(version));
}
