import { useCallback, useState, type ReactNode } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { Text } from '@/components/KText';
import Colors from '@/constants/Colors';
import { fontSize, fontWeight, radius, spacing, tapTarget } from '@/constants/Theme';
import { BackButton, themedEdgeStyle } from '@/components/grammar/Themed';
import AnswerInput from '@/components/learn/AnswerInput';
import GameFrame from '@/components/practice/GameFrame';
import SpeakButton from '@/components/SpeakButton';
import SpeechTalkConsent from '@/components/speech/SpeechTalkConsent';
import { getDb } from '@/lib/database';
import { useGrammarColors } from '@/lib/grammarColors';
import { t } from '@/lib/i18n';
import { pairOf, type Lang } from '@/lib/languagePair';
import { unanswered } from '@/lib/speech/chat/session';
import { loadChatConsent, saveChatConsent } from '@/lib/speech/chat/store';
import type { ChatTurn } from '@/lib/speech/chat/types';
import { useMariaChat } from '@/lib/speech/chat/useMariaChat';
import ScreenFeedback from '@/lib/screenFeedback';
import { useTheme } from '@/lib/ThemeContext';
import { useLoadOnMount } from '@/lib/useLoadOnMount';

// The written chat with María (Speak tab): its own one-time notice, then one endless thread with one typed field. The bell's
// sheet switches her daily notification and clears what she remembers. The logic is lib/speech/chat.

interface Props {
  source: Lang;
  onBack: () => void;
  onTalk: () => void;
}

// Her line with the fixed form in green and the words she explains underlined.
function marked(turn: ChatTurn, green: string, onWord: (word: string) => void): ReactNode {
  const low = turn.text.toLowerCase();
  const spans = [...(turn.words ?? []).map((w) => ({ text: w.word, word: true })), ...(turn.fix ? [{ text: turn.fix.right, word: false }] : [])]
    .map((s) => ({ ...s, at: low.indexOf(s.text.toLowerCase()) }))
    .filter((s) => s.at >= 0)
    .sort((a, b) => a.at - b.at);
  const out: ReactNode[] = [];
  let done = 0;
  for (const s of spans) {
    if (s.at < done) continue;
    out.push(turn.text.slice(done, s.at));
    done = s.at + s.text.length;
    const piece = turn.text.slice(s.at, done);
    out.push(
      s.word ? (
        <Text key={s.at} testID={`maria-word-${s.text}`} onPress={() => onWord(s.text)} style={styles.word}>{piece}</Text>
      ) : (
        <Text key={s.at} testID="maria-fix" style={{ color: green, fontWeight: fontWeight.bold }}>{piece}</Text>
      ),
    );
  }
  out.push(turn.text.slice(done));
  return out;
}

export default function MariaChat({ source, onBack, onTalk }: Props) {
  const { theme } = useTheme();
  const colors = Colors[theme];
  const g = useGrammarColors();
  const sx = t().speechTalk;
  const mx = t().mariaChat;
  const chat = useMariaChat(source);
  const { open, state, busy, error } = chat;
  const [consent, setConsent] = useState<boolean | null>(null);
  const [typed, setTyped] = useState('');
  const [shown, setShown] = useState<ReadonlySet<string>>(new Set());
  const [sheet, setSheet] = useState<'closed' | 'open' | 'confirm'>('closed');

  const load = useCallback(async () => {
    const ok = await loadChatConsent(getDb());
    setConsent(ok);
    if (ok) await open();
  }, [open]);
  useLoadOnMount(load);

  if (consent === false) {
    return (
      <SpeechTalkConsent
        target="es"
        text={mx.consent}
        onAccept={() => {
          void saveChatConsent(getDb());
          setConsent(true);
          void open();
        }}
      />
    );
  }
  if (!state) return <ScreenFeedback placement="header" level="-" languagePair={pairOf('es')} currentCard="speech-maria-chat" />;

  const turns = state.turns;
  const errText = { offline: sx.errOffline, auth: sx.errAuth, limit: sx.errLimit, busy: sx.errBusy, timeout: sx.errTimeout, bad: sx.errBad, aborted: '' }[error ?? 'aborted'];
  const send = () => {
    if (chat.send(typed)) setTyped('');
  };
  const toggle = (k: string) => setShown((s) => {
    const n = new Set(s);
    if (!n.delete(k)) n.add(k);
    return n;
  });
  const button = (testID: string, label: string, onPress: () => void) => (
    <Pressable testID={testID} accessibilityRole="button" onPress={onPress} style={[styles.small, themedEdgeStyle(g), { borderColor: colors.border, backgroundColor: colors.card }]}>
      <Text style={[styles.smallText, { color: colors.text }]}>{label}</Text>
    </Pressable>
  );

  const top = (
    <View>
      <View style={styles.top}>
        <BackButton testID="maria-back" onPress={onBack} pressStyle={styles.press} arrowStyle={[styles.backArrow, { color: colors.text }]} />
        <Text style={[styles.title, { color: colors.text }]}>María</Text>
        <Pressable testID="maria-talk" accessibilityRole="button" accessibilityLabel={mx.talk} onPress={onTalk} style={styles.press}>
          <Text style={[styles.icon, { color: colors.text }]}>🎤</Text>
        </Pressable>
        <Pressable
          testID="maria-bell"
          accessibilityRole="button"
          accessibilityLabel={mx.bell}
          accessibilityState={{ selected: chat.bell }}
          onPress={() => setSheet((s) => (s === 'closed' ? 'open' : 'closed'))}
          style={styles.press}
        >
          <Text testID="maria-bell-icon" style={[styles.icon, { color: colors.text }]}>{chat.bell ? '🔔' : '🔕'}</Text>
        </Pressable>
      </View>
      {sheet === 'open' && (
        <View style={styles.sheet}>
          {button('maria-notify', `${mx.notify}: ${chat.bell ? sx.switchOn : sx.switchOff}`, () => void chat.toggleBell())}
          {button('maria-forget', mx.forget, () => setSheet('confirm'))}
        </View>
      )}
      {sheet === 'confirm' && (
        <View style={styles.sheet}>
          <Text style={[styles.note, { color: colors.text }]}>{mx.forgetAsk}</Text>
          {button('maria-forget-yes', mx.forgetYes, () => {
            chat.forget();
            setSheet('closed');
          })}
          {button('maria-forget-no', mx.cancel, () => setSheet('open'))}
        </View>
      )}
    </View>
  );

  const footer = (
    <View style={styles.footer}>
      {chat.asking && <Text testID="maria-permission" style={[styles.note, { color: colors.textMuted }]}>{mx.permLine}</Text>}
      {!busy && unanswered(state) && (
        <View style={styles.row}>
          <Text testID="maria-error" style={[styles.errText, { color: colors.dangerText }]}>{errText}</Text>
          {button('maria-retry', sx.retry, () => void chat.retry())}
        </View>
      )}
      <View style={styles.row}>
        <View style={styles.field}>
          <AnswerInput testID="maria-input" target="es" cardKey={`maria-${turns.length}`} value={typed} onChangeText={setTyped} onSubmitEditing={send} placeholder={mx.placeholder} />
        </View>
        <Pressable testID="maria-send" accessibilityRole="button" disabled={!typed.trim() || busy} onPress={send} style={[styles.small, { backgroundColor: colors.tint, opacity: typed.trim() && !busy ? 1 : 0.5 }]}>
          <Text style={[styles.smallText, { color: colors.onTint }]}>{sx.send}</Text>
        </Pressable>
      </View>
    </View>
  );

  return (
    <GameFrame testID="maria-screen" target="es" currentCard="speech-maria-chat" hideLevelCounter keepFieldAboveDock top={top} footer={footer} scrollKey={`${turns.length}-${busy}`}>
      <View style={styles.box}>
        {turns.map((turn, i) => {
          const mine = turn.who === 'me';
          return (
            <View key={`${turn.at}-${i}`} style={mine ? styles.rowMe : styles.rowAi}>
              <View testID={mine ? 'maria-bubble-me' : 'maria-bubble-ai'} style={[styles.bubble, themedEdgeStyle(g), { borderColor: colors.border, backgroundColor: mine ? colors.tint : colors.card }]}>
                <Text style={[styles.bubbleText, { color: mine ? colors.onTint : colors.text }]}>
                  {mine ? turn.text : marked(turn, colors.successText, (w) => toggle(`${turn.at}:${w}`))}
                </Text>
                {!mine && <SpeakButton testID={`maria-replay-${i}`} accessibilityLabel={sx.listenAgain} onPress={() => chat.say(turn.text)} style={styles.press} iconStyle={styles.toolIcon} />}
              </View>
              {!mine && turn.fix && !turn.text.toLowerCase().includes(turn.fix.right.toLowerCase()) && (
                <Text testID="maria-fix" style={[styles.note, { color: colors.successText }]}>{turn.fix.right}</Text>
              )}
              {!mine && turn.words?.filter((w) => shown.has(`${turn.at}:${w.word}`)).map((w) => (
                <Text key={w.word} testID={`maria-gloss-${w.word}`} style={[styles.note, { color: colors.textMuted }]}>{sx.meaning(w.word, w.gloss)}</Text>
              ))}
            </View>
          );
        })}
        {busy && <Text testID="maria-writing" style={[styles.note, { color: colors.textMuted }]}>{mx.writing}</Text>}
      </View>
    </GameFrame>
  );
}

const styles = StyleSheet.create({
  top: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, paddingHorizontal: spacing.xl, paddingTop: spacing.sm, paddingBottom: spacing.md },
  press: { minHeight: tapTarget, minWidth: tapTarget, alignItems: 'center', justifyContent: 'center' },
  backArrow: { fontSize: fontSize.xxl },
  title: { flex: 1, fontSize: fontSize.lg, fontWeight: fontWeight.bold },
  icon: { fontSize: fontSize.xl },
  sheet: { paddingHorizontal: spacing.xl, paddingBottom: spacing.md, gap: spacing.sm },
  box: { marginHorizontal: spacing.xl, paddingTop: spacing.md, gap: spacing.md },
  rowAi: { alignItems: 'flex-start', gap: spacing.xs },
  rowMe: { alignItems: 'flex-end' },
  bubble: { maxWidth: '90%', borderWidth: 2, borderRadius: radius.md, padding: spacing.md, flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  bubbleText: { flexShrink: 1, fontSize: fontSize.lg },
  word: { textDecorationLine: 'underline' },
  toolIcon: { fontSize: fontSize.lg },
  note: { fontSize: fontSize.sm },
  footer: { gap: spacing.sm },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  field: { flex: 1 },
  errText: { flex: 1, fontSize: fontSize.sm, fontWeight: fontWeight.semibold },
  small: { minHeight: tapTarget, borderRadius: radius.md, borderWidth: 2, paddingHorizontal: spacing.md, alignItems: 'center', justifyContent: 'center' },
  smallText: { fontSize: fontSize.md, fontWeight: fontWeight.semibold },
});
