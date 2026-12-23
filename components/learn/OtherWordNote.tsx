import type { StyleProp, TextStyle } from 'react-native';
import { Text } from '@/components/KText';
import { t } from '@/lib/i18n';

// The typed word is another card's right word (lib/learn/otherCardWord.ts): information, not an error.
export default function OtherWordNote({ word, short, style }: { word: string; short?: boolean; style: StyleProp<TextStyle> }) {
  return <Text testID="learn-other-word" accessibilityLiveRegion="polite" style={style}>{short ? t().pcic.otherWordTooShort(word) : t().pcic.otherWordToo(word)}</Text>;
}
