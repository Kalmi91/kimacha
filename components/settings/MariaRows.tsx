import { useCallback, useState, type ComponentType, type ReactNode } from 'react';
import { Alert, StyleSheet, View } from 'react-native';
import { Text } from '@/components/KText';

import { BrutalSwitch } from '@/components/grammar/Brutal';
import Colors from '@/constants/Colors';
import { getDb } from '@/lib/database';
import { t } from '@/lib/i18n';
import { forgetNotes, loadBell, switchBell } from '@/lib/speech/chat/settings';
import { loadChatConsent } from '@/lib/speech/chat/store';
import { talkAvailable } from '@/lib/speech/talk/config';
import { useTheme } from '@/lib/ThemeContext';
import { useLoadOnMount } from '@/lib/useLoadOnMount';

// The written chat with María: her daily message and forgetting her notes. They are here and not on the chat itself, where they
// took the room of the conversation. Nothing until the learner has accepted the chat's notice.
export default function MariaRows({ Row }: { Row: ComponentType<{ onPress?: () => void; children: ReactNode }> }) {
  const { theme } = useTheme();
  const colors = Colors[theme];
  const mx = t().mariaChat;
  // null: no chat yet (or not read yet)
  const [bell, setBell] = useState<boolean | null>(null);
  // notes to forget: María's or Arnold's
  const [notes, setNotes] = useState(false);
  const [forgotten, setForgotten] = useState(false);
  const load = useCallback(async () => {
    if (!talkAvailable()) return;
    const maria = await loadChatConsent(getDb());
    setNotes(maria || (await loadChatConsent(getDb(), 'arnold')));
    if (maria) setBell(await loadBell(getDb()));
  }, []);
  useLoadOnMount(load);
  if (!notes) return null;
  const forget = () =>
    Alert.alert(mx.forget, mx.forgetAsk, [
      { text: mx.cancel, style: 'cancel' },
      { text: mx.forgetYes, style: 'destructive', onPress: () => void forgetNotes(getDb()).then(() => setForgotten(true)) },
    ]);
  return (
    <>
      {bell !== null && <Row>
        <View style={styles.box}>
          <Text style={[styles.label, { color: colors.text }]}>{mx.daily}</Text>
          <Text style={[styles.hint, { color: colors.textMuted }]}>{mx.dailyHint}</Text>
        </View>
        <BrutalSwitch testID="settings-maria-daily" accessibilityLabel={mx.daily} value={bell} onValueChange={(v) => void switchBell(getDb(), v).then(setBell)} />
      </Row>}
      <Row onPress={forget}>
        <View testID="settings-maria-forget" style={styles.box}>
          <Text style={[styles.label, { color: colors.text }]}>{mx.forget}</Text>
          <Text testID={forgotten ? 'settings-maria-forgotten' : undefined} style={[styles.hint, { color: colors.textMuted }]}>{forgotten ? mx.forgotten : mx.forgetHint}</Text>
        </View>
      </Row>
    </>
  );
}

const styles = StyleSheet.create({
  box: { flex: 1, marginRight: 12 },
  label: { fontSize: 16, fontWeight: '600' },
  hint: { fontSize: 12, fontWeight: '500', marginTop: 2 },
});
