import { useRef } from 'react';
import { TextInput, type StyleProp, type TextInputProps, type TextStyle } from 'react-native';

import Colors from '@/constants/Colors';
import { useTheme } from '@/lib/ThemeContext';
import { useGrammarColors } from '@/lib/grammarColors';
import { themedInputStyle } from '@/components/grammar/Themed';
import { answerInputProps } from '@/lib/inputProps';
import { useFocusOnNewCard } from '@/lib/learn/useFocusOnNewCard';
import { styles } from './pcicStyles';

// The ONE typed-answer field (look = the word field of the Learn card). The keyboard opens through
// useFocusOnNewCard whenever `cardKey` changes; there is no autoFocus.
type Props = Pick<TextInputProps, 'value' | 'onChangeText' | 'onSubmitEditing' | 'editable' | 'placeholder' | 'testID' | 'returnKeyType' | 'accessibilityLabel'> & {
  cardKey: string;
  ready?: boolean;
  style?: StyleProp<TextStyle>;
};

export default function AnswerInput({ cardKey, ready = true, style, ...rest }: Props) {
  const { theme } = useTheme();
  const colors = Colors[theme];
  const g = useGrammarColors();
  const inputRef = useRef<TextInput>(null);
  useFocusOnNewCard(inputRef, ready, cardKey);
  return (
    <TextInput
      key={cardKey}
      ref={inputRef}
      style={[styles.input, { color: colors.text, borderColor: colors.tabIconDefault }, themedInputStyle(g), style]}
      placeholderTextColor={colors.tabIconDefault}
      {...rest}
      {...answerInputProps}
    />
  );
}
