// A screen under another one stays mounted in the stack (on web it stays visible too), and so does a tab the learner left: what
// speaks for the whole window (the corner button, a line that replaces a toast) asks this first. No navigation context
// (jest renders bare, or a mock without the hook): counts as focused.
// expo-router is read lazily: jest cannot load the real package, so tests that do not mock it fall back to "focused".
let useIsFocused = (): boolean => true;
try {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  useIsFocused = require('expo-router').useIsFocused ?? useIsFocused;
} catch {
  // stays "focused"
}

export function useScreenFocused(): boolean {
  try {
    return useIsFocused();
  } catch {
    return true;
  }
}
