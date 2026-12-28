import type { StyleProp, TextStyle } from 'react-native';
import { Text } from '@/components/KText';
import { t } from '@/lib/i18n';

// The typed word is right too, but the card asks another word or its dictionary form (lib/learn/otherCardWord.ts): information, not an error.
export default function OtherWordNote({ word, form, short, style }: { word: string; form?: boolean; short?: boolean; style: StyleProp<TextStyle> }) {
  const s = t().pcic;
  const text = form ? (short ? s.otherFormTooShort : s.otherFormToo) : short ? s.otherWordTooShort : s.otherWordToo;
  return <Text testID="learn-other-word" accessibilityLiveRegion="polite" style={style}>{text(word)}</Text>;
}
