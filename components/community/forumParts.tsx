// The forum's buttons, writing forms and confirmation (components/community/Forum.tsx puts them together).
import { Modal, Pressable, StyleSheet, TextInput, View, type TextInputProps } from 'react-native';

import { BrutalBox } from '@/components/grammar/Brutal';
import { ActionButton, themedInputStyle } from '@/components/grammar/Themed';
import { Text } from '@/components/KText';
import TroubleCat from '@/components/TroubleCat';
import Colors from '@/constants/Colors';
import { fontSize, fontWeight, lineHeight, radius, spacing, tapTarget } from '@/constants/Theme';
import {
  FORUM_BODY_MAX, FORUM_TITLE_MAX, FORUM_TITLE_MIN, clearSendFailure, getDraft, postNick, sendOnce, setDraft, useDraft, useSendState,
  type ForumFailure, type ForumResult,
} from '@/lib/cloud/forum';
import { requestCloudSignIn } from '@/lib/cloud/guest';
import { clearSession, loadSession } from '@/lib/cloud/session';
import { NAME_MAX } from '@/lib/cloud/validate';
import { useGrammarColors } from '@/lib/grammarColors';
import { t } from '@/lib/i18n';
import { useTheme } from '@/lib/ThemeContext';
import { useModalInsets } from '@/lib/useModalInsets';
import { useWideDialog } from '@/lib/useWideLayout';

// A guest opens the sign-in chooser over the app, as the Settings row does. With a stored session (the server refused its
// token), or after another tab removed it, nothing listens for the chooser: the page restarts at the sign-in (the drafts
// are kept, forum.ts).
function openSignIn() {
  if (!loadSession() && requestCloudSignIn()) return;
  clearSession();
  window.location.reload();
}

export function errorText(failure: ForumFailure): string {
  const s = t().community;
  switch (failure.error) {
    case 'locked': return s.errorLimit(Math.max(1, Math.ceil((failure.retryAfterSec ?? 0) / 3600)));
    case 'banned': return s.banned;
    case 'name_taken': return s.errorNickTaken;
    case 'own_name': return s.errorOwnName;
    case 'has_nick': return s.errorHasNick;
    case 'network': return s.errorNetwork;
    case 'bad_token': return s.expired;
    case 'not_found': return s.errorGone;
    case 'has_replies': return s.errorHasReplies;
    case 'bad_input': return s.errorBadText;
    default: return s.errorServer;
  }
}

/** Not something the learner did: the server cannot be reached, or it failed. */
export const isOutage = (failure: ForumFailure): boolean => failure.error === 'network' || failure.error === 'server';

export function Button({ testID, label, onPress, disabled, quiet }: { testID: string; label: string; onPress: () => void; disabled?: boolean; quiet?: boolean }) {
  const { theme } = useTheme();
  const colors = Colors[theme];
  return (
    <ActionButton
      testID={testID}
      label={label}
      onPress={onPress}
      disabled={disabled}
      fill={quiet ? 'paper' : 'a'}
      classicStyle={[styles.button, { backgroundColor: quiet ? colors.card : colors.tint, borderColor: colors.tint }, disabled && styles.disabled]}
      classicTextStyle={[styles.buttonText, { color: quiet ? colors.text : colors.onTint }]}
    />
  );
}

/** The small "report" / "delete" under a message. */
export function LinkButton({ testID, label, onPress, danger }: { testID: string; label: string; onPress: () => void; danger?: boolean }) {
  const { theme } = useTheme();
  const colors = Colors[theme];
  return (
    <Pressable testID={testID} accessibilityRole="button" onPress={onPress} style={styles.link}>
      <Text style={[styles.linkText, { color: danger ? colors.dangerText : colors.textMuted }]}>{label}</Text>
    </Pressable>
  );
}

export function Note({ testID, text, danger }: { testID?: string; text: string; danger?: boolean }) {
  const { theme } = useTheme();
  const colors = Colors[theme];
  return <Text testID={testID} style={[styles.note, { color: danger ? colors.dangerText : colors.textMuted }]}>{text}</Text>;
}

/** The sentence and the button in place of a field: a guest, or an expired sign-in. */
export function SignInBox({ expired = false }: { expired?: boolean }) {
  const s = t().community;
  return (
    <View testID={expired ? 'forum-expired' : 'forum-guest'} style={styles.form}>
      <Note text={expired ? s.expired : s.guest} />
      <Button testID="forum-signin" label={s.signIn} onPress={openSignIn} />
    </View>
  );
}

export function SendError({ failure }: { failure: ForumFailure | null }) {
  const s = t().community;
  if (!failure) return null;
  return (
    <View style={styles.form}>
      {isOutage(failure) ? <TroubleCat testID="forum-error" detail={errorText(failure)} small /> : <Note testID="forum-error" text={errorText(failure)} danger />}
      {failure.error === 'bad_token' ? <Button testID="forum-signin" label={s.signIn} onPress={openSignIn} /> : null}
    </View>
  );
}

function Field(props: TextInputProps) {
  const { theme } = useTheme();
  const colors = Colors[theme];
  const g = useGrammarColors();
  return (
    <TextInput
      {...props}
      accessibilityLabel={props.placeholder}
      placeholderTextColor={colors.tabIconDefault}
      textAlignVertical={props.multiline ? 'top' : 'center'}
      style={[styles.input, props.multiline && styles.multiline, { color: colors.text, borderColor: colors.tabIconDefault }, themedInputStyle(g)]}
    />
  );
}

// One request at a time, however often the button is tapped and the field reopened (`key`: its draft).
function useSend(key: string) {
  const { sending, failure } = useSendState(key);
  const run = async <T,>(request: () => Promise<ForumResult<T>>, done: (data: T) => void, failed?: (f: ForumFailure) => void) => {
    const res = await sendOnce(key, request);
    if (!res) return;
    if (res.ok) done(res.data);
    else failed?.(res);
  };
  return { sending, failure, clear: () => clearSendFailure(key), run };
}

// the draft goes only when it is still what was sent
const clearSent = (key: string, sent: string) => {
  if (getDraft(key) === sent) setDraft(key, '');
};

export function NickForm({ token, onSaved, onHasNick }: { token: string; onSaved: (nick: string) => void; onHasNick: () => void }) {
  const s = t().community;
  const [nick, setNick] = useDraft('nick');
  const { sending, failure, clear, run } = useSend('nick');
  const save = () =>
    run(
      () => postNick(token, nick),
      (data) => {
        clearSent('nick', nick);
        onSaved(data.nick);
      },
      (f) => {
        if (f.error === 'has_nick') onHasNick();
      },
    );
  return (
    <View testID="forum-nick" style={styles.form}>
      <Note text={s.nickIntro} />
      <Field testID="forum-nick-input" placeholder={s.nickField} value={nick} maxLength={NAME_MAX} autoCorrect={false} onChangeText={(v) => { setNick(v); clear(); }} />
      {/* a rule of the name, not of a message */}
      {failure?.error === 'bad_input' ? <Note testID="forum-error" text={s.nickRule} danger /> : <SendError failure={failure} />}
      <Button testID="forum-nick-save" label={sending ? '…' : s.nickSave} onPress={save} disabled={sending || !nick.trim()} />
    </View>
  );
}

/** A reply, or with `titleKey` a new topic. The texts stay in their drafts until the server has taken them. */
export function Composer({ bodyKey, titleKey, onSend, onSent, onFailure }: {
  bodyKey: string;
  titleKey?: string;
  onSend: (title: string, body: string) => Promise<ForumResult<{ id: number }>>;
  onSent: (id: number, body: string) => void;
  onFailure: (f: ForumFailure) => void;
}) {
  const s = t().community;
  const [body, setBody] = useDraft(bodyKey);
  const [title, setTitle] = useDraft(titleKey ?? '');
  const { sending, failure, clear, run } = useSend(bodyKey);
  const titleShort = titleKey !== undefined && title.trim().length < FORUM_TITLE_MIN;
  const send = () =>
    run(
      () => onSend(title, body),
      (data) => {
        clearSent(bodyKey, body);
        if (titleKey) clearSent(titleKey, title);
        onSent(data.id, body.trim());
      },
      onFailure,
    );
  return (
    <View testID="forum-composer" style={styles.form}>
      <Note testID="forum-care" text={s.care} />
      {titleKey ? (
        <>
          <Field testID="forum-title-input" placeholder={s.topicTitle} value={title} maxLength={FORUM_TITLE_MAX} onChangeText={(v) => { setTitle(v); clear(); }} />
          {titleShort && title !== '' ? <Note text={s.titleHint} /> : null}
        </>
      ) : null}
      <Field testID="forum-body-input" placeholder={titleKey ? s.topicText : s.replyText} value={body} maxLength={FORUM_BODY_MAX} multiline onChangeText={(v) => { setBody(v); clear(); }} />
      <SendError failure={failure} />
      <Button testID="forum-send" label={sending ? '…' : s.send} onPress={send} disabled={sending || titleShort || !body.trim()} />
    </View>
  );
}

/** The in-app "are you sure" of delete and report; a refusal is said in the same box. */
export function ConfirmBox({ id, question, yes, request, onDone, onClose }: {
  id: string;
  question: string;
  yes: string;
  request: () => Promise<ForumResult<unknown>>;
  onDone: () => void;
  onClose: () => void;
}) {
  const { theme } = useTheme();
  const colors = Colors[theme];
  const g = useGrammarColors();
  const s = t().community;
  const { sending, failure, clear, run } = useSend(id);
  const dialog = useWideDialog();
  const modalInsets = useModalInsets();
  const close = () => {
    clear();
    onClose();
  };
  const content = (
    <>
      <Text style={[styles.question, { color: colors.text }]}>{question}</Text>
      <SendError failure={failure} />
      <Button testID="forum-confirm-yes" label={sending ? '…' : yes} onPress={() => run(request, onDone)} disabled={sending} />
      <Button testID="forum-confirm-no" label={s.cancel} onPress={close} quiet />
    </>
  );
  return (
    <Modal visible transparent animationType="fade" onRequestClose={close}>
      <View testID="forum-confirm" style={[styles.overlay, { backgroundColor: colors.overlay }, modalInsets.overlay(spacing.xl)]}>
        {g.brutal ? (
          <BrutalBox style={dialog.frame} boxStyle={styles.box}>{content}</BrutalBox>
        ) : (
          <View style={[styles.box, styles.classicBox, { backgroundColor: g.paper }, dialog.box]}>{content}</View>
        )}
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  form: { gap: spacing.sm },
  button: { minHeight: tapTarget, borderRadius: radius.lg, borderWidth: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: spacing.lg },
  buttonText: { fontSize: fontSize.md, lineHeight: lineHeight.md, fontWeight: fontWeight.bold },
  disabled: { opacity: 0.4 },
  link: { minHeight: tapTarget, minWidth: tapTarget, alignSelf: 'flex-end', alignItems: 'flex-end', justifyContent: 'center' },
  linkText: { fontSize: fontSize.sm, lineHeight: lineHeight.sm, textDecorationLine: 'underline' },
  note: { fontSize: fontSize.sm, lineHeight: lineHeight.sm },
  input: { minHeight: tapTarget, borderWidth: 1, borderRadius: radius.md, padding: spacing.md, fontSize: fontSize.md },
  multiline: { minHeight: tapTarget * 3 },
  overlay: { flex: 1, justifyContent: 'center', padding: spacing.xl },
  box: { padding: spacing.xl, gap: spacing.md },
  classicBox: { borderRadius: radius.lg },
  question: { fontSize: fontSize.md, lineHeight: lineHeight.md },
});
