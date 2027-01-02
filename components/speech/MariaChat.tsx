import { useCallback, useEffect, useState, type ReactNode } from 'react';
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
import { useNoRestart } from '@/lib/noRestart';
import { sayLines } from '@/lib/speech/chat/level';
import { unanswered } from '@/lib/speech/chat/session';
import { loadChatConsent, saveChatConsent } from '@/lib/speech/chat/store';
import type { ChatTurn } from '@/lib/speech/chat/types';
import { useLiveFix } from '@/lib/speech/chat/useLiveFix';
import { useMariaChat } from '@/lib/speech/chat/useMariaChat';
import ScreenFeedback from '@/lib/screenFeedback';
import { useTheme } from '@/lib/ThemeContext';
import { useLoadOnMount } from '@/lib/useLoadOnMount';

// The written chat with María (Speak tab): its own one-time notice, then one endless thread with one typed field.
// Her daily notification and what she remembers are in the app's Settings (components/settings/MariaRows.tsx). The logic is lib/speech/chat.

interface Props {
  source: Lang;
  onBack: () => void;
  onTalk: () => void;
}

/** The pause between two bubbles of a new answer. */
export const REVEAL_MS = 1000;

// One of her bubbles with the fixed form in green and the words she explains underlined, each in the first line that has it.
function marked(turn: ChatTurn, lines: string[], k: number, green: string, onWord: (word: string) => void): ReactNode {
  const text = lines[k];
  const low = text.toLowerCase();
  const spans = [...(turn.words ?? []).map((w) => ({ text: w.word, word: true })), ...(turn.fix ? [{ text: turn.fix.right, word: false }] : [])]
    .map((s) => ({ ...s, at: low.indexOf(s.text.toLowerCase()) }))
    .filter((s) => s.at >= 0 && lines.findIndex((l) => l.toLowerCase().includes(s.text.toLowerCase())) === k)
    .sort((a, b) => a.at - b.at);
  const out: ReactNode[] = [];
  let done = 0;
  for (const s of spans) {
    if (s.at < done) continue;
    out.push(text.slice(done, s.at));
    done = s.at + s.text.length;
    const piece = text.slice(s.at, done);
    out.push(
      s.word ? (
        <Text key={s.at} testID={`maria-word-${s.text}`} onPress={() => onWord(s.text)} style={styles.word}>{piece}</Text>
      ) : (
        <Text key={s.at} testID="maria-fix" style={{ color: green, fontWeight: fontWeight.bold }}>{piece}</Text>
      ),
    );
  }
  out.push(text.slice(done));
  return out;
}

// One line with the right form of a word that is surely wrong ("tieno → tengo"), worked out on the phone. Its place is always kept, so the
// field and the chat never move when it comes or goes.
function FixLine({ typed, color }: { typed: string; color: string }) {
  const fix = useLiveFix(typed);
  // the arrow alone, unseen, keeps the exact height: a blank one has none in a browser, and the arrow may come from a taller font
  return (
    <Text testID="maria-livefix" numberOfLines={1} accessibilityLiveRegion="polite" accessibilityElementsHidden={!fix} importantForAccessibility={fix ? 'auto' : 'no'} style={[styles.liveFix, { color, opacity: fix ? 1 : 0 }]}>
      {fix ? `${fix.wrong} → ${fix.right}` : '→'}
    </Text>
  );
}

export default function MariaChat({ source, onBack, onTalk }: Props) {
  useNoRestart();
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

  const load = useCallback(async () => {
    const ok = await loadChatConsent(getDb());
    setConsent(ok);
    if (ok) await open();
  }, [open]);
  useLoadOnMount(load);

  // Only the answer that arrived now, while it is the last turn, comes bubble by bubble; the rest is there at once.
  const lastTurn = state?.turns[state.turns.length - 1];
  const coming = lastTurn && lastTurn.at === chat.fresh ? sayLines(lastTurn.text).length : 0;
  const [reveal, setReveal] = useState({ at: 0, n: 1 });
  const revealed = reveal.at === chat.fresh ? reveal.n : 1;
  useEffect(() => {
    if (revealed >= coming) return;
    const timer = setTimeout(() => setReveal({ at: chat.fresh, n: revealed + 1 }), REVEAL_MS);
    return () => clearTimeout(timer);
  }, [chat.fresh, revealed, coming]);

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
    <View style={styles.top}>
      <BackButton testID="maria-back" onPress={onBack} pressStyle={styles.press} arrowStyle={[styles.backArrow, { color: colors.text }]} />
      <Text style={[styles.title, { color: colors.text }]}>María</Text>
      <Pressable testID="maria-talk" accessibilityRole="button" accessibilityLabel={mx.talk} onPress={onTalk} style={styles.press}>
        <Text style={[styles.icon, { color: colors.text }]}>🎤</Text>
      </Pressable>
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
      <FixLine typed={typed} color={colors.successText} />
      <View style={styles.row}>
        {/* one field for the whole chat: a new one for every message closed the keyboard and opened it again, twice per message */}
        <View style={styles.field}>
          <AnswerInput testID="maria-input" target="es" cardKey="maria" style={styles.input} value={typed} onChangeText={setTyped} onSubmitEditing={send} submitBehavior="submit" placeholder={mx.placeholder} />
        </View>
        <Pressable testID="maria-send" accessibilityRole="button" disabled={!typed.trim() || busy} onPress={send} style={[styles.small, { backgroundColor: colors.tint, opacity: typed.trim() && !busy ? 1 : 0.5 }]}>
          <Text style={[styles.smallText, { color: colors.onTint }]}>{sx.send}</Text>
        </Pressable>
      </View>
    </View>
  );

  return (
    <GameFrame testID="maria-screen" target="es" currentCard="speech-maria-chat" hideLevelCounter keepFieldAboveDock top={top} footer={footer} scrollKey={`${turns.length}-${busy}-${revealed}`}>
      <View style={styles.box}>
        {turns.map((turn, i) => {
          const mine = turn.who === 'me';
          const lines = mine ? [turn.text] : sayLines(turn.text);
          const shownLines = coming && i === turns.length - 1 ? lines.slice(0, revealed) : lines;
          const all = shownLines.length === lines.length;
          return (
            <View key={`${turn.at}-${i}`} style={mine ? styles.rowMe : styles.rowAi}>
              {shownLines.map((line, k) => (
                <View key={k} testID={mine ? 'maria-bubble-me' : 'maria-bubble-ai'} style={[styles.bubble, themedEdgeStyle(g), { borderColor: colors.border, backgroundColor: mine ? colors.tint : colors.card }]}>
                  <Text style={[styles.bubbleText, { color: mine ? colors.onTint : colors.text }]}>
                    {mine ? line : marked(turn, lines, k, colors.successText, (w) => toggle(`${turn.at}:${w}`))}
                  </Text>
                  {!mine && <SpeakButton testID={k ? `maria-replay-${i}-${k}` : `maria-replay-${i}`} accessibilityLabel={sx.listenAgain} onPress={() => chat.say(line)} style={styles.press} iconStyle={styles.toolIcon} />}
                </View>
              ))}
              {!mine && all && turn.fix && !lines.some((l) => l.toLowerCase().includes(turn.fix!.right.toLowerCase())) && (
                <Text testID="maria-fix" style={[styles.note, { color: colors.successText }]}>{turn.fix.right}</Text>
              )}
              {!mine && turn.words?.filter((w) => shown.has(`${turn.at}:${w.word}`)).map((w) => (
                <Text key={w.word} testID={`maria-gloss-${w.word}`} style={[styles.note, { color: colors.textMuted }]}>{sx.meaning(w.word, w.gloss)}</Text>
              ))}
            </View>
          );
        })}
        {(busy || revealed < coming) && <Text testID="maria-writing" style={[styles.note, { color: colors.textMuted }]}>{mx.writing}</Text>}
      </View>
    </GameFrame>
  );
}

const styles = StyleSheet.create({
  top: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, paddingHorizontal: spacing.xl, paddingBottom: spacing.xs },
  press: { minHeight: tapTarget, minWidth: tapTarget, alignItems: 'center', justifyContent: 'center' },
  backArrow: { fontSize: fontSize.xxl },
  title: { flex: 1, fontSize: fontSize.lg, fontWeight: fontWeight.bold },
  icon: { fontSize: fontSize.xl },
  box: { marginHorizontal: spacing.xl, paddingTop: spacing.md, gap: spacing.md },
  rowAi: { alignItems: 'flex-start', gap: spacing.xs },
  rowMe: { alignItems: 'flex-end' },
  bubble: { maxWidth: '90%', borderWidth: 2, borderRadius: radius.md, padding: spacing.md, flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  bubbleText: { flexShrink: 1, fontSize: fontSize.lg },
  word: { textDecorationLine: 'underline' },
  toolIcon: { fontSize: fontSize.lg },
  note: { fontSize: fontSize.sm },
  footer: { gap: spacing.sm },
  liveFix: { fontSize: fontSize.md, fontWeight: fontWeight.semibold, paddingHorizontal: spacing.xs, marginBottom: -spacing.xs },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  field: { flex: 1 },
  // from the left: in a centred field every new letter moves the whole line
  input: { textAlign: 'left' },
  errText: { flex: 1, fontSize: fontSize.sm, fontWeight: fontWeight.semibold },
  small: { minHeight: tapTarget, borderRadius: radius.md, borderWidth: 2, paddingHorizontal: spacing.md, alignItems: 'center', justifyContent: 'center' },
  smallText: { fontSize: fontSize.md, fontWeight: fontWeight.semibold },
});
