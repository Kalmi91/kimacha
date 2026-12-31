import { useImperativeHandle, useRef, useState, type Ref } from 'react';
import { Platform, TextInput, type StyleProp, type TextInputProps, type TextStyle } from 'react-native';

import Colors from '@/constants/Colors';
import { useTheme } from '@/lib/ThemeContext';
import { useGrammarColors } from '@/lib/grammarColors';
import { useSkin } from '@/lib/useSkin';
import { themedInputStyle } from '@/components/grammar/Themed';
import { answerInputProps } from '@/lib/inputProps';
import { useFocusOnNewCard } from '@/lib/learn/useFocusOnNewCard';
import { useReaskOnTap } from '@/lib/learn/useReaskOnTap';
import { noWebOutline } from '@/lib/gradientStyle';
import { t } from '@/lib/i18n';
import { useAccentKeys } from './useAccentKeys';
import { styles } from './pcicStyles';

// The ONE typed-answer field (look = the word field of the Learn card). The keyboard opens through
// useFocusOnNewCard whenever `cardKey` changes; there is no autoFocus.
// `bare`: the caller owns the look (only `style` is applied), no accent key row, no focus on a new card, no default placeholder;
// for fields that are not a Learn-card word field (exam / mock tasks, notes) and fields that run their own focus call.
// `stockKeyboard`: no answerInputProps (a dictated answer needs the stock keyboard with its suggestion bar and microphone).
// `inputRef`: the caller's ref (object or callback) to the field (refocus, blur), set next to AnswerInput's own.
type Props = Pick<TextInputProps, 'value' | 'onChangeText' | 'onSubmitEditing' | 'editable' | 'placeholder' | 'placeholderTextColor' | 'testID' | 'returnKeyType' | 'accessibilityLabel' | 'onFocus' | 'onBlur' | 'onLayout' | 'submitBehavior' | 'multiline' | 'keyboardType' | 'onContentSizeChange'> & {
  target: string;
  cardKey: string;
  ready?: boolean;
  style?: StyleProp<TextStyle>;
  bare?: boolean;
  stockKeyboard?: boolean;
  inputRef?: Ref<TextInput>;
};

// In a browser the focus ring of a field without its own frame follows the corners of the box around it.
const webBoxCorners = Platform.OS === 'web' ? ({ borderRadius: 'inherit' } as unknown as TextStyle) : null;

// `useAnswerInput`: the same field as `{ row, input }` elements, for callers whose layout or tests need the field as a direct child.
export function useAnswerInput({ target, cardKey, ready = true, style, value, onChangeText, placeholder, onFocus, onBlur, bare, stockKeyboard, inputRef: outerRef, ...rest }: Props) {
  const { theme } = useTheme();
  const colors = Colors[theme];
  const g = useGrammarColors();
  // Kitchen radio's second colour (yellow) and Sweet's (pale pink) do not show as a frame on white, Race day's is the colour of the frame: the filled colour.
  // One line's is the red line, which reads as "wrong": the ink.
  const look = useSkin().skin.look;
  const focusColor = look === 'radio' || look === 'sweet' || look === 'race' ? g.a : look === 'line' ? g.ink : g.b;
  const inputRef = useRef<TextInput>(null);
  useImperativeHandle(outerRef, () => inputRef.current as TextInput); // the caller's ref (object or callback) points at the field
  const [focused, setFocused] = useState(false);
  // A checked answer that is locked must not bring the keyboard back: no late focus, and Android is told not to show it.
  const locked = rest.editable === false;
  useFocusOnNewCard(inputRef, ready && !bare, cardKey, locked);
  const onPress = useReaskOnTap(inputRef, !locked);
  const accent = useAccentKeys(target, locked || !!bare, value ?? '', onChangeText ?? (() => {}), inputRef, colors, g);
  const input = (
    <TextInput
      key={cardKey}
      ref={inputRef}
      style={bare ? [webBoxCorners, style] : [styles.input, { color: colors.text, borderColor: colors.tabIconDefault }, themedInputStyle(g), g.soft && focused && { borderColor: focusColor, borderWidth: 2, ...noWebOutline() }, style]}
      value={value} onChangeText={onChangeText} onSelectionChange={accent.onSelectionChange} onPress={onPress}
      onFocus={(e) => { setFocused(true); onFocus?.(e); }} onBlur={(e) => { setFocused(false); onBlur?.(e); }}
      placeholder={bare ? placeholder : placeholder ?? t().card.typeIn(target)}
      placeholderTextColor={colors.tabIconDefault}
      {...(locked && Platform.OS === 'android' ? { showSoftInputOnFocus: false } : null)}
      {...rest}
      {...(stockKeyboard ? null : answerInputProps)}
    />
  );
  return { row: accent.row, input };
}

export default function AnswerInput(props: Props) {
  const f = useAnswerInput(props);
  return <>{f.row}{f.input}</>;
}
