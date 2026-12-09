import { StyleSheet } from 'react-native';
import { Text } from '@/components/KText';

import { t } from '@/lib/i18n';
import { useWebSoundHint } from '@/lib/webSoundHint';

// Row 768: one short line on a web card whose read-aloud cannot be heard (lib/webSoundHint.ts); nothing on Android.
export default function WebSoundHint({ langs, color }: { langs: string[]; color: string }) {
  const hint = useWebSoundHint(langs);
  if (!hint) return null;
  const s = t().audio;
  const text = hint.kind === 'noVoice' ? s.webNoVoice(hint.lang) : hint.kind === 'noEngine' ? s.webNoEngine : s.webTap;
  return <Text testID="web-sound-hint" style={[styles.hint, { color }]}>{text}</Text>;
}

const styles = StyleSheet.create({
  hint: { fontSize: 14, textAlign: 'center', marginTop: 4 },
});
