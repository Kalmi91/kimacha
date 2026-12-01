import { useEffect, useRef } from 'react';
import type { TextInput, TextInputProps } from 'react-native';
import AccentKeys from '@/components/learn/AccentKeys';
import { accentKeysFor, insertAtCaret } from '@/lib/accentKeys';
import type { GrammarColors } from '@/lib/grammarColors';
import type { ThemeColors } from '@/constants/Theme';

type Caret = { start: number; end: number };
type Field = { focus?: () => void; setSelection?: (a: number, b: number) => void; setSelectionRange?: (a: number, b: number) => void };

// The accent key row (Hungarian, before Check) + the caret tracking of the answer field.
// The caret lives in a ref (no re-render per caret move). Native: TextInput.setSelection; web: the ref is the input element.
export function useAccentKeys(
  target: string, graded: boolean, typedAnswer: string, setTypedAnswer: (v: string) => void,
  inputRef: React.RefObject<TextInput | null>, colors: ThemeColors, g: GrammarColors,
) {
  const caretRef = useRef<Caret | null>(null);
  // a new card starts with "append at the end"
  useEffect(() => { caretRef.current = null; }, [target]);
  const keys = graded ? [] : accentKeysFor(target);
  const onKey = (ch: string) => {
    const r = insertAtCaret(typedAnswer, caretRef.current, ch);
    setTypedAnswer(r.text);
    caretRef.current = { start: r.caret, end: r.caret };
    const field = inputRef.current as unknown as Field | null;
    field?.focus?.();
    // after the new text has rendered
    setTimeout(() => { field?.setSelection?.(r.caret, r.caret); field?.setSelectionRange?.(r.caret, r.caret); }, 0);
  };
  const onSelectionChange: TextInputProps['onSelectionChange'] = (e) => { caretRef.current = e.nativeEvent.selection; };
  const row = keys.length > 0 ? <AccentKeys keys={keys} onKey={onKey} colors={colors} g={g} /> : null;
  return { row, onSelectionChange };
}
