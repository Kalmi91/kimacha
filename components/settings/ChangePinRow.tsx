import { useState, type ReactNode } from 'react';
import { StyleSheet, TextInput, View } from 'react-native';

import { Text } from '@/components/KText';
import { errorText } from '@/components/cloud/CloudLogin';
import { ActionButton, themedInputStyle } from '@/components/grammar/Themed';
import Colors from '@/constants/Colors';
import { fontSize, fontWeight, lineHeight, radius, spacing, tapTarget } from '@/constants/Theme';
import { changePin } from '@/lib/cloud/api';
import { loadSession } from '@/lib/cloud/session';
import { useHasSession } from '@/lib/cloud/useHasSession';
import { PIN_MAX, isValidNewPin, isValidPin } from '@/lib/cloud/validate';
import { useGrammarColors } from '@/lib/grammarColors';
import { t } from '@/lib/i18n';
import { useTheme } from '@/lib/ThemeContext';

// Settings, web, signed in only: a row that opens the PIN change under itself. The server signs out every other device with it.
// `Row` is the settings row of the caller (SettingsScreen.tsx), so the two never look different.
export default function ChangePinRow({ Row }: { Row: (props: { onPress?: () => void; children: ReactNode }) => ReactNode }) {
  const s = t().cloud;
  const signedIn = useHasSession();
  const { theme } = useTheme();
  const colors = Colors[theme];
  const g = useGrammarColors();
  const [open, setOpen] = useState(false);
  const [pin, setPin] = useState('');
  const [newPin, setNewPin] = useState('');
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<{ text: string; bad: boolean } | null>(null);
  if (!signedIn) return null;

  const canSave = isValidPin(pin) && isValidNewPin(newPin) && !busy;
  const save = async () => {
    const token = loadSession()?.token;
    if (!canSave || !token) return;
    setBusy(true);
    const res = await changePin(token, pin, newPin);
    setBusy(false);
    if (res.ok) {
      setPin('');
      setNewPin('');
      setNote({ text: s.pinChanged, bad: false });
    } else {
      setNote({ text: res.error === 'bad_token' ? s.errorExpired : errorText(res), bad: true });
    }
  };

  const field = (testID: string, label: string, value: string, onChange: (v: string) => void) => (
    <TextInput
      testID={testID}
      accessibilityLabel={label}
      style={[styles.input, { color: colors.text, borderColor: colors.tabIconDefault }, themedInputStyle(g)]}
      value={value}
      onChangeText={(v) => { onChange(v.replace(/\D/g, '')); setNote(null); }}
      placeholder={label}
      placeholderTextColor={colors.tabIconDefault}
      maxLength={PIN_MAX}
      secureTextEntry
      keyboardType="number-pad"
      inputMode="numeric"
      autoCorrect={false}
    />
  );

  return (
    <>
      <Row onPress={() => setOpen((o) => !o)}>
        <Text testID="change-pin-row" style={[styles.label, { color: colors.text }]}>{s.pinChange}</Text>
      </Row>
      {open ? (
        <View style={styles.form}>
          <Text style={[styles.text, { color: colors.textMuted }]}>{s.pinChangeHint}</Text>
          {field('change-pin-current', s.pinCurrent, pin, setPin)}
          {field('change-pin-new', s.pinNew, newPin, setNewPin)}
          {note ? <Text testID="change-pin-note" style={[styles.text, { color: note.bad ? colors.dangerText : colors.text }]}>{note.text}</Text> : null}
          <ActionButton
            testID="change-pin-save"
            label={s.pinSave}
            onPress={save}
            disabled={!canSave}
            classicStyle={[styles.button, { backgroundColor: colors.tint, opacity: canSave ? 1 : 0.4 }]}
            classicTextStyle={[styles.buttonText, { color: colors.onTint }]}
          />
        </View>
      ) : null}
    </>
  );
}

const styles = StyleSheet.create({
  label: { flex: 1, fontSize: fontSize.md, lineHeight: lineHeight.md, fontWeight: '600' },
  form: { gap: spacing.sm, paddingVertical: spacing.sm, maxWidth: 360, width: '100%' },
  text: { fontSize: fontSize.sm, lineHeight: lineHeight.sm },
  input: { minHeight: tapTarget, borderWidth: 1, borderRadius: radius.md, paddingHorizontal: spacing.md, fontSize: fontSize.md },
  button: { minHeight: tapTarget, borderRadius: radius.lg, alignItems: 'center', justifyContent: 'center' },
  buttonText: { fontSize: fontSize.lg, fontWeight: fontWeight.bold },
});
