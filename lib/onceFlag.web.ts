// Web twin of onceFlag.ts: the flag lives in localStorage; a private window or blocked site data means "not stored".
export function isFlagSet(key: string): boolean {
  try {
    return localStorage.getItem(key) !== null;
  } catch {
    return false;
  }
}

export function setFlag(key: string): void {
  try {
    localStorage.setItem(key, '1');
  } catch {
    // not stored: the next start behaves as the first one
  }
}

export function clearFlag(key: string): void {
  try {
    localStorage.removeItem(key);
  } catch {
    // still set: the next clear tries again
  }
}

/** A small text kept the same way; null = none. */
export function readNote(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

export function writeNote(key: string, text: string | null): void {
  try {
    if (text === null) localStorage.removeItem(key);
    else localStorage.setItem(key, text);
  } catch {
    // not stored: the next load reads the old one
  }
}
