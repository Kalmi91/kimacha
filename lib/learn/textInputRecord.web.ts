// The web has no React Native record of the focused field (react-native-web), and the native file's import stops the
// web export. useFocusOnNewCard never clears the record on the web, so this stays a no-op.
export function forgetFocusedInput(_input: unknown): void {}
