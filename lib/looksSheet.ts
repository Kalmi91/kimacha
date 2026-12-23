// The one-time "Four new looks" sheet (components/LooksSheet.tsx): only for someone who used the app before. Both ways
// out of the onboarding mark it as seen for a new user. The flag is a once flag (lib/onceFlag.ts), not in the backup.
import { isFlagSet, setFlag } from '@/lib/onceFlag';

export const LOOKS_SHEET_KEY = 'kimacha.looksSheetSeen';

export const isLooksSheetDue = (): boolean => !isFlagSet(LOOKS_SHEET_KEY);

export const markLooksSheetSeen = (): void => setFlag(LOOKS_SHEET_KEY);
