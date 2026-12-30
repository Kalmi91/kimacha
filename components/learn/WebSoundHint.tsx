import { useEffect, useState } from 'react';
import { StyleSheet } from 'react-native';
import { Text } from '@/components/KText';

import { legibleOn } from '@/constants/Skins';
import { t } from '@/lib/i18n';
import { useGrammarColors } from '@/lib/grammarColors';
import { useScreenFocused } from '@/lib/useScreenFocused';
import { type CardTexts, noteMissingShown, useWebSoundHint } from '@/lib/webSoundHint';

// Row 768: one short line on a web card whose read-aloud cannot be heard (lib/webSoundHint.ts); nothing on Android.
export default function WebSoundHint({ texts, color, ground }: { texts: CardTexts; color: string; ground?: string }) {
  const hint = useWebSoundHint(texts);
  const g = useGrammarColors();
  const missing = useScreenFocused() && !!hint && hint.kind !== 'tap';
  useEffect(() => (missing ? noteMissingShown() : undefined), [missing]);
  // The first touch hides the "tap" line between the press and the release: its space stays until the next card, or the button
  // under the finger would move away and the tap would be lost.
  const card = JSON.stringify(texts);
  const [tapCard, setTapCard] = useState<string | null>(null);
  if (hint?.kind === 'tap' && tapCard !== card) setTapCard(card);
  const s = t().audio;
  if (!hint) return tapCard === card ? <Text testID="web-sound-hint-space" aria-hidden style={[styles.hint, styles.space]}>{s.webTap}</Text> : null;
  const text = hint.kind === 'noVoice' ? s.webNoVoice(hint.lang) : hint.kind === 'noEngine' ? s.webNoEngine : s.webTap;
  return <Text testID="web-sound-hint" style={[styles.hint, { color: legibleOn(color, ground ?? g.paper) }]}>{text}</Text>;
}

const styles = StyleSheet.create({
  hint: { fontSize: 14, textAlign: 'center', marginTop: 4 },
  space: { opacity: 0 },
});
