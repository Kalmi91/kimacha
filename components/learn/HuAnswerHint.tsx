import type { StyleProp, TextStyle } from 'react-native';
import { Text } from '@/components/KText';
import { t } from '@/lib/i18n';
import type { PcicItem, PcicTarget } from '@/data/pcic';

// A Hungarian card says that one " / " answer is enough, and that a verb is asked in its dictionary form (he/she, present);
// a card that already names the person ("I go", "te vagy") keeps that form and gets no verb line.
export default function HuAnswerHint({ item, target, answerText, style }: {
  item: PcicItem; target: PcicTarget; answerText: string | undefined; style: StyleProp<TextStyle>;
}) {
  const alternatives = target === 'hu' && item.kind !== 'sentence' ? (answerText ?? '').split(' / ') : [];
  const asksPerson = /^(I|you|he|she|it|we|they)\b/i.test(item.en) || alternatives.some(a => /^(én|te|ő|mi|ti|ők) /.test(a.trim()));
  const s = t().pcic;
  const hints = [
    alternatives.length > 1 ? s.huOneAnswerEnough : '',
    alternatives.length > 0 && item.pos === 'verb' && !asksPerson ? s.huVerbDictForm : '',
  ].filter(Boolean);
  if (hints.length === 0) return null;
  return <Text testID="learn-answer-hint" style={style}>{hints.join(' ')}</Text>;
}
