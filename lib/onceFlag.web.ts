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
