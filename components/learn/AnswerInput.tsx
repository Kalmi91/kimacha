import { useRef, useState } from 'react';
import { TextInput, type StyleProp, type TextInputProps, type TextStyle } from 'react-native';

import Colors from '@/constants/Colors';
import { useTheme } from '@/lib/ThemeContext';
import { useGrammarColors } from '@/lib/grammarColors';
import { themedInputStyle } from '@/components/grammar/Themed';
import { answerInputProps } from '@/lib/inputProps';
import { useFocusOnNewCard } from '@/lib/learn/useFocusOnNewCard';
import { noWebOutline } from '@/lib/gradientStyle';
import { t } from '@/lib/i18n';
import { useAccentKeys } from './useAccentKeys';
import { styles } from './pcicStyles';

// The ONE typed-answer field (look = the word field of the Learn card). The keyboard opens through
// useFocusOnNewCard whenever `cardKey` changes; there is no autoFocus.
type Props = Pick<TextInputProps, 'value' | 'onChangeText' | 'onSubmitEditing' | 'editable' | 'placeholder' | 'testID' | 'returnKeyType' | 'accessibilityLabel'> & {
  target: string;
  cardKey: string;
  ready?: boolean;
  style?: StyleProp<TextStyle>;
};

export default function AnswerInput({ target, cardKey, ready = true, style, value, onChangeText, placeholder, ...rest }: Props) {
  const { theme } = useTheme();
  const colors = Colors[theme];
  const g = useGrammarColors();
  const inputRef = useRef<TextInput>(null);
  const [focused, setFocused] = useState(false);
  useFocusOnNewCard(inputRef, ready, cardKey);
  const accent = useAccentKeys(target, rest.editable === false, value ?? '', onChangeText ?? (() => {}), inputRef, colors, g);
  return (
    <>
    {accent.row}
    <TextInput
      key={cardKey}
      ref={inputRef}
      style={[styles.input, { color: colors.text, borderColor: colors.tabIconDefault }, themedInputStyle(g), g.soft && focused && { borderColor: g.b, borderWidth: 2, ...noWebOutline() }, style]}
      value={value} onChangeText={onChangeText} onSelectionChange={accent.onSelectionChange}
      onFocus={() => setFocused(true)} onBlur={() => setFocused(false)}
      placeholder={placeholder ?? t().card.typeIn(target)}
      placeholderTextColor={colors.tabIconDefault}
      {...rest}
      {...answerInputProps}
    />
    </>
  );
}
