import { useState } from 'react';
import { ScrollView, StyleSheet, TextInput, View } from 'react-native';
import { Text } from '@/components/KText';

import TroubleCat from '@/components/TroubleCat';
import StartStage, { STAGE_CONTENT, stageTitle } from '@/components/StartStage';
import { ActionButton, TitleText, themedInputStyle } from '@/components/grammar/Themed';
import Colors from '@/constants/Colors';
import { fontSize, fontWeight, lineHeight, radius, spacing, tapTarget } from '@/constants/Theme';
import { login, type CloudFailure, type LoginData } from '@/lib/cloud/api';
import { NAME_MAX, PIN_MAX, PIN_NEW_LEN, isValidName, isValidNewPin, isValidPin } from '@/lib/cloud/validate';
import { useGrammarColors } from '@/lib/grammarColors';
import { t } from '@/lib/i18n';
import { pairOf } from '@/lib/languagePair';
import ScreenFeedback from '@/lib/screenFeedback';
import { useTheme } from '@/lib/ThemeContext';
import { useWideLayout } from '@/lib/useWideLayout';

// The web sign-in screen: name + PIN (4 digits for a new account, an older one may have up to 8). A new name makes a new account, a known name with the right PIN
// brings the saved progress back. The caller (CloudGate) takes over once login() answered with a token.
// `mode` only changes the texts (what to type where); the backend call is the same. `onBack` adds a Back button.
export function errorText(failure: CloudFailure): string {
  const s = t().cloud;
  switch (failure.error) {
    case 'bad_pin':
      return s.errorBadPin;
    case 'locked':
      return s.errorLocked(Math.max(1, Math.ceil((failure.retryAfterSec ?? 0) / 60)));
    case 'network':
      return s.errorNetwork;
    case 'bad_input':
      return s.errorBadInput;
    case 'no_account':
      return s.errorNoAccount;
    case 'signup_limit':
      return s.errorSignupLimit;
    case 'name_taken':
      return s.errorNameTaken;
    default:
      return s.errorServer;
  }
}

// What the visitor can correct; anything else is an outage.
const LEARNER_ERRORS: CloudFailure['error'][] = ['bad_pin', 'locked', 'bad_input', 'name_taken', 'no_account', 'signup_limit'];

// A PIN field: digits only, hidden. `isNew`: it takes a new PIN, so no more digits than one may have. Also the two fields of the PIN change (components/settings/ChangePinRow.tsx).
export function PinInput({ testID, label, placeholder, value, onChange, onSubmit, isNew }: { testID: string; label: string; placeholder: string; value: string; onChange: (v: string) => void; onSubmit: () => void; isNew?: boolean }) {
  const { theme } = useTheme();
  const colors = Colors[theme];
  const g = useGrammarColors();
  return (
    <TextInput
      testID={testID}
      accessibilityLabel={label}
      style={[styles.input, { color: colors.text, borderColor: colors.tabIconDefault }, themedInputStyle(g)]}
      value={value}
      onChangeText={(v) => onChange(v.replace(/\D/g, ''))}
      placeholder={placeholder}
      placeholderTextColor={colors.tabIconDefault}
      maxLength={isNew ? PIN_NEW_LEN : PIN_MAX}
      secureTextEntry
      keyboardType="number-pad"
      inputMode="numeric"
      autoCapitalize="none"
      autoCorrect={false}
      onSubmitEditing={onSubmit}
    />
  );
}

export default function CloudLogin({ mode, onLoggedIn, onBack }: { mode: 'signin' | 'create'; onLoggedIn: (data: LoginData) => void; onBack?: () => void }) {
  const s = t().cloud;
  const creating = mode === 'create';
  const { theme } = useTheme();
  const colors = Colors[theme];
  const g = useGrammarColors();
  const wide = useWideLayout();
  const [name, setName] = useState('');
  const [pin, setPin] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<CloudFailure | null>(null);
  const canSubmit = isValidName(name) && (creating ? isValidNewPin(pin) : isValidPin(pin)) && !busy;

  const submit = async () => {
    if (!canSubmit) return;
    setBusy(true);
    setError(null);
    const res = await login(name, pin);
    if (res.ok) {
      onLoggedIn(res.data);
      return;
    }
    setBusy(false);
    setError(res);
  };

  const inputStyle = [styles.input, { color: colors.text, borderColor: colors.tabIconDefault }, themedInputStyle(g)];
  return (
    <View testID="cloud-login" style={[styles.container, { backgroundColor: colors.background }]}>
      <StartStage>
      <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">
        <View style={[styles.form, wide && styles.wideForm]}>
          <TitleText variant="title" style={[styles.title, { color: g.ink }, wide && stageTitle]}>{creating ? s.createTitle : s.signinTitle}</TitleText>
          <Text style={[styles.hint, { color: g.mu }, wide && styles.wideHint]}>{creating ? s.createHint : s.signinHint}</Text>
          <Text style={[styles.label, { color: g.ink }]}>{s.nameLabel}</Text>
          <TextInput
            testID="cloud-login-name"
            accessibilityLabel={s.nameLabel}
            style={inputStyle}
            value={name}
            onChangeText={(v) => { setName(v); setError(null); }}
            placeholder={s.namePlaceholder}
            placeholderTextColor={colors.tabIconDefault}
            maxLength={NAME_MAX}
            autoCapitalize="words"
            autoCorrect={false}
            returnKeyType="next"
          />
          <Text style={[styles.label, { color: g.ink }]}>{creating ? s.createPinLabel : s.pinLabel}</Text>
          <PinInput
            testID="cloud-login-pin"
            label={creating ? s.createPinLabel : s.pinLabel}
            placeholder={creating ? s.createPinPlaceholder : s.pinLabel}
            value={pin}
            onChange={(v) => { setPin(v); setError(null); }}
            onSubmit={submit}
            isNew={creating}
          />
          {error && LEARNER_ERRORS.includes(error.error) ? <Text testID="cloud-login-error" style={[styles.error, { color: colors.dangerText }]}>{errorText(error)}</Text> : null}
          {error && !LEARNER_ERRORS.includes(error.error) ? <TroubleCat testID="cloud-login-error" detail={errorText(error)} small /> : null}
          <ActionButton
            testID="cloud-login-submit"
            label={creating ? s.createSubmit : s.signinSubmit}
            onPress={submit}
            fill={wide ? 'a' : undefined}
            disabled={!canSubmit}
            brutalStyle={styles.button}
            classicStyle={[styles.button, styles.classicButton, { backgroundColor: colors.tint, opacity: canSubmit ? 1 : 0.4 }]}
            classicTextStyle={[styles.classicButtonText, { color: colors.onTint }]}
          />
          {onBack ? (
            <ActionButton
              testID="cloud-login-back"
              label={s.back}
              onPress={onBack}
              fill="paper"
              brutalStyle={styles.button}
              classicStyle={[styles.button, styles.classicButton, { borderWidth: 1, borderColor: colors.tint }]}
              classicTextStyle={[styles.classicButtonText, { color: colors.tintText }]}
            />
          ) : null}
        </View>
      </ScrollView>
      </StartStage>
      {/* the feedback button works before sign-in too: it sends the text to the feedback sheet, no account needed.
          The pair is not known yet, so it is the default of a fresh install (en→es). */}
      <ScreenFeedback level="-" languagePair={pairOf('es')} currentCard="cloud-login" />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  scroll: { flexGrow: 1, justifyContent: 'center', alignItems: 'center', padding: spacing.xl },
  form: { width: '100%', maxWidth: 360, gap: spacing.sm },
  title: { fontSize: fontSize.xl, lineHeight: lineHeight.xl, textAlign: 'center' },
  hint: { fontSize: fontSize.sm, lineHeight: lineHeight.sm, textAlign: 'center', marginBottom: spacing.md },
  label: { fontSize: fontSize.sm, lineHeight: lineHeight.sm },
  input: { minHeight: tapTarget, borderWidth: 1, borderRadius: radius.md, paddingHorizontal: spacing.md, fontSize: fontSize.md },
  error: { fontSize: fontSize.sm, lineHeight: lineHeight.sm },
  wideForm: { maxWidth: STAGE_CONTENT },
  wideHint: { fontSize: fontSize.md, lineHeight: 24, textAlign: 'left' },
  button: { alignSelf: 'stretch', marginTop: spacing.md },
  classicButton: { minHeight: tapTarget, borderRadius: radius.lg, alignItems: 'center', justifyContent: 'center' },
  classicButtonText: { fontSize: fontSize.lg, fontWeight: fontWeight.bold },
});
