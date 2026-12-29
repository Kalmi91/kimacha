// Name + PIN rules of the web cloud login, shared by the login screen (lib/cloud/) and the
// Worker (cloud/worker.ts), so the two can never disagree about what an account name is.

export const NAME_MIN = 2;
export const NAME_MAX = 24;

// The account key: NFC, trimmed, inner whitespace collapsed, lowercased.
// "Kálmán " and "kálmán" are the same account; the typed form is kept only for display.
export function nameKey(raw: string): string {
  return raw.normalize('NFC').trim().replace(/\s+/g, ' ').toLowerCase();
}

export function isValidName(raw: string): boolean {
  const k = nameKey(raw);
  return k.length >= NAME_MIN && k.length <= NAME_MAX;
}

// A new PIN (new account, PIN change) has PIN_NEW_LEN digits. For a few hours on 2026-12-29 a new one had to have 6 to 8: those
// accounts still sign in with theirs, so signing in takes PIN_MIN to PIN_MAX digits.
export const PIN_MIN = 4;
export const PIN_NEW_LEN = 4;
export const PIN_MAX = 8;

/** A PIN someone may sign in with. */
export function isValidPin(pin: string): boolean {
  return /^\d+$/.test(pin) && pin.length >= PIN_MIN && pin.length <= PIN_MAX;
}

/** A PIN an account may get from now on. */
export function isValidNewPin(pin: string): boolean {
  return isValidPin(pin) && pin.length === PIN_NEW_LEN;
}
