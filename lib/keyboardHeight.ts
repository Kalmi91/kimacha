import Storage from 'expo-sqlite/kv-store';
import { Dimensions, type KeyboardMetrics } from 'react-native';

// Android can say that the keyboard is there before it has begun to slide in: its height is then still 0, or minus the navigation
// bar. React Native sends keyboardDidShow only once for each opening, so no better number follows, and the docked Check stayed
// behind the keys until the keyboard was closed and opened again. Then the height comes from the top edge of the keyboard, from
// the last opening that was measured right, or, on a phone that had none yet, from a share of the screen.
const REAL_MIN = 100;
const KEY = 'kimacha.keyboardHeight';
// Gboard with its suggestions is 0.32 of the screen on the emulator; a bar that stands a little too high can still be pressed
const SHARE = 0.36;

let known: number | null = null;

function lastHeight(): number | null {
  if (known !== null) return known;
  try {
    known = Number(Storage.getItemSync(KEY)) || null;
  } catch {
    // not readable: as on a phone that had none yet
  }
  return known;
}

function remember(height: number): void {
  if (height === lastHeight()) return;
  known = height;
  try {
    Storage.setItemSync(KEY, String(height));
  } catch {
    // not stored: it holds until the app closes
  }
}

/** The height of the keys from what the keyboard event (or Keyboard.metrics()) says; 0 = no keyboard. `bottomInset`: the navigation bar. */
export function keyboardHeight(metrics: KeyboardMetrics | undefined, bottomInset: number): number {
  if (!metrics) return 0;
  if (metrics.height >= REAL_MIN) {
    remember(metrics.height);
    return metrics.height;
  }
  const screen = Dimensions.get('screen').height;
  const fromTop = screen - metrics.screenY - bottomInset;
  const last = lastHeight();
  const height = fromTop >= REAL_MIN && fromTop < screen * 0.6 ? fromTop : last !== null && last < screen * 0.6 ? last : Math.round(screen * SHARE);
  console.warn(`keyboard: reported height ${metrics.height}, top ${metrics.screenY} of ${screen}; used ${height}`);
  return height;
}
