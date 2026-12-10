// React Native's own record of the focused field: focus() on a field it counts as focused does nothing. Clearing
// only the record (the field keeps its focus) lets focus() ask for the keyboard again.
// A native-only file: the web build takes textInputRecord.web.ts instead, because Expo refuses this import on the web.
const TextInputState: { blurInput(input: unknown): void } =
  require('react-native/Libraries/Components/TextInput/TextInputState').default;

export function forgetFocusedInput(input: unknown): void {
  TextInputState.blurInput(input);
}
