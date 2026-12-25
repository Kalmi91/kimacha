import type { StyleProp, TextStyle } from 'react-native';
import { Text } from '@/components/KText';

// The meaning on a new-word card, always under the word and with an equals sign: "yo" / "= I". A bare "I" (the English
// of "yo") looked like a text cursor, and beginners thought they had to type there.
export default function WordMeaning({ text, style }: { text: string; style: StyleProp<TextStyle> }) {
  return (
    <Text accessibilityLabel={text} style={style}>
      {'= '}
      <Text testID="intro-translation">{text}</Text>
    </Text>
  );
}
