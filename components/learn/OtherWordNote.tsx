import type { StyleProp, TextStyle } from 'react-native';
import { Text } from '@/components/KText';
import { t } from '@/lib/i18n';

// The typed word is another card's right word (lib/learn/otherCardWord.ts): information, not an error.
export default function OtherWordNote({ word, style }: { word: string; style: StyleProp<TextStyle> }) {
  return <Text testID="learn-other-word" accessibilityLiveRegion="polite" style={style}>{t().pcic.otherWordToo(word)}</Text>;
}
