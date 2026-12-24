// A tiny persistent "seen once" flag (native), on the expo-sqlite key-value store. Every access is wrapped:
// a failure means "not set", never a crash. The web twin is onceFlag.web.ts.
import Storage from 'expo-sqlite/kv-store';

export function isFlagSet(key: string): boolean {
  try {
    return Storage.getItemSync(key) !== null;
  } catch {
    return false;
  }
}

export function setFlag(key: string): void {
  try {
    Storage.setItemSync(key, '1');
  } catch {
    // not stored: the next start behaves as the first one
  }
}

export function clearFlag(key: string): void {
  try {
    Storage.removeItemSync(key);
  } catch {
    // still set: the next clear tries again
  }
}
