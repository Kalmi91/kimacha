import { useCallback, useEffect, useRef, type RefObject } from 'react';
import { AppState, Keyboard, Platform, type TextInput } from 'react-native';

import { forgetFocusedInput } from './textInputRecord';

// The phone can end the keyboard app for lack of memory. A field tapped at that moment takes the focus, no keyboard
// comes, and another tap is no new request, because focus() on a focused field does nothing. So a tapped field asks
// again by itself, this long after the tap, until the keyboard has shown up. Without a native blur, for the same
// reason as in useFocusOnNewCard. Not on the web: there the browser owns the keyboard.
const REASK_MS = [700, 2000, 4500];

export function useReaskOnTap(inputRef: RefObject<TextInput | null>, editable: boolean): () => void {
  const cancel = useRef(() => {});
  // a field that gets locked (the answer was checked) stops asking
  useEffect(() => () => cancel.current(), [editable]);
  return useCallback(() => {
    cancel.current();
    if (Platform.OS === 'web' || !editable || Keyboard.isVisible()) return;
    const stop = () => { timers.forEach(clearTimeout); shown.remove(); };
    const ask = () => {
      const input = inputRef.current;
      if (!input?.isFocused() || AppState.currentState !== 'active') { stop(); return; }
      // in the log of an emulator run: was no keyboard there, or did Android only not tell of it (then Check is behind the keys)
      console.warn('keyboard: no event after a tap on the field, asking again');
      forgetFocusedInput(input);
      input.focus();
    };
    const timers = REASK_MS.map((ms) => setTimeout(ask, ms));
    const shown = Keyboard.addListener('keyboardDidShow', stop); // it came: closing it with Back must stay closed
    cancel.current = stop;
  }, [inputRef, editable]);
}
