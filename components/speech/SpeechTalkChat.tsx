import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { Text } from '@/components/KText';
import Colors from '@/constants/Colors';
import { fontSize, fontWeight, radius, spacing, tapTarget } from '@/constants/Theme';
import { BackButton, themedEdgeStyle } from '@/components/grammar/Themed';
import AnswerInput from '@/components/learn/AnswerInput';
import GameFrame from '@/components/practice/GameFrame';
import SpeakButton from '@/components/SpeakButton';
import TroubleCat from '@/components/TroubleCat';
import type { PcicTarget } from '@/data/pcic';
import { useGrammarColors } from '@/lib/grammarColors';
import { t } from '@/lib/i18n';
import type { useTalk } from '@/lib/speech/talk/useTalk';
import type { TalkFocus, TalkTurn } from '@/lib/speech/talk/types';
import { useTheme } from '@/lib/ThemeContext';

// S4 of the AI conversation: María's and the learner's bubbles, the feedback bar (green after ok, yellow after fix; the corrected
// sentence is NOT shown here, it is on the end screen), the big microphone, "Type it" (the one typed field) and End.
// Blind mode (the eye in the header): María's bubbles show "•••" until tapped (only that bubble), no mark, no new words; the voice is the same.

type Talk = ReturnType<typeof useTalk>;

interface Props {
  target: PcicTarget;
  focus: TalkFocus;
  talk: Talk;
  blind: boolean;
  onBlind: (blind: boolean) => void;
  onBack: () => void;
}

// María's line with the practised word marked
function withMark(text: string, word: string | undefined, color: string) {
  if (!word) return text;
  const at = text.toLowerCase().indexOf(word.toLowerCase());
  if (at < 0) return text;
  return (
    <>
      {text.slice(0, at)}
      <Text testID="speech-talk-mark" style={{ color, fontWeight: fontWeight.bold, textDecorationLine: 'underline' }}>{text.slice(at, at + word.length)}</Text>
      {text.slice(at + word.length)}
    </>
  );
}

export default function SpeechTalkChat({ target, focus, talk, blind, onBlind, onBack }: Props) {
  const { theme } = useTheme();
  const colors = Colors[theme];
  const g = useGrammarColors();
  const sx = t().speechTalk;
  const [typed, setTyped] = useState('');
  const [shown, setShown] = useState<ReadonlySet<string>>(new Set());
  const [peek, setPeek] = useState<ReadonlySet<number>>(new Set());
  const { state, phase, error, typing } = talk;
  const turns: TalkTurn[] = state?.turns ?? [];
  const last = turns[turns.length - 1];
  const lastAi = [...turns].reverse().find((x) => x.who === 'ai');
  const mark = state?.current?.item?.text;
  const label = { words: sx.focusWords, mistakes: sx.focusMistakes, grammar: sx.focusGrammar, mixed: sx.focusMixed }[focus];
  const errText = { offline: sx.errOffline, auth: sx.errAuth, limit: sx.errLimit, busy: sx.errBusy, timeout: sx.errTimeout, bad: sx.errBad, aborted: '' }[error ?? 'aborted'];
  const keyTrouble = error === 'auth' || error === 'limit'; // for the learner to solve, waiting does not help
  const micText = { speaking: sx.micSpeaking, listening: sx.micListening, thinking: sx.micThinking, idle: sx.micTap }[phase];
  const toggle = (k: string) => setShown((s) => {
    const n = new Set(s);
    if (!n.delete(k)) n.add(k);
    return n;
  });
  const peekAt = (i: number) => setPeek((s) => {
    const n = new Set(s);
    if (!n.delete(i)) n.add(i);
    return n;
  });
  const send = () => {
    const text = typed.trim();
    if (!text) return;
    setTyped('');
    talk.sendTyped(text);
  };

  const top = (
    <View style={styles.top}>
      <BackButton testID="speech-talk-back" onPress={onBack} pressStyle={styles.backPress} arrowStyle={[styles.backArrow, { color: colors.text }]} />
      <View style={styles.topText}>
        <Text testID="speech-talk-material" style={[styles.topTitle, { color: colors.text }]}>{label}</Text>
        <Text testID="speech-talk-minutes" style={[styles.topCount, { color: colors.textMuted }]}>{sx.minutes(talk.minutes)}</Text>
      </View>
      <Pressable
        testID="speech-talk-blind"
        accessibilityRole="button"
        accessibilityLabel={sx.setBlind}
        accessibilityState={{ selected: blind }}
        onPress={() => {
          setPeek(new Set());
          onBlind(!blind);
        }}
        style={styles.backPress}
      >
        <Text style={[styles.eye, { color: colors.text, opacity: blind ? 1 : 0.5 }]}>{blind ? '🙈' : '👁'}</Text>
      </Pressable>
    </View>
  );

  const footer = (
    <View style={styles.footer}>
      {error !== null && (
        <View style={styles.errRow}>
          {errText !== '' && (keyTrouble ? (
            <Text testID="speech-talk-error" style={[styles.errText, { color: colors.dangerText }]}>{errText}</Text>
          ) : (
            <View style={styles.errCat}><TroubleCat testID="speech-talk-trouble" detailTestID="speech-talk-error" detail={errText} small /></View>
          ))}
          <Pressable testID="speech-talk-retry" accessibilityRole="button" onPress={talk.retry} style={[styles.small, themedEdgeStyle(g), { borderColor: colors.border, backgroundColor: colors.card }]}>
            <Text style={[styles.smallText, { color: colors.text }]}>{sx.retry}</Text>
          </Pressable>
        </View>
      )}
      {typing && (
        <View style={styles.typeRow}>
          <View style={styles.typeField}>
            <AnswerInput
              testID="speech-talk-input"
              target={target}
              cardKey={`talk-${turns.length}`}
              value={typed}
              onChangeText={setTyped}
              onSubmitEditing={send}
              placeholder={sx.typePlaceholder}
            />
          </View>
          <Pressable testID="speech-talk-send" accessibilityRole="button" disabled={!typed.trim() || phase === 'thinking'} onPress={send} style={[styles.small, { backgroundColor: colors.tint, opacity: typed.trim() ? 1 : 0.5 }]}>
            <Text style={[styles.smallText, { color: colors.onTint }]}>{sx.send}</Text>
          </Pressable>
        </View>
      )}
      <View style={styles.controls}>
        <Pressable testID="speech-talk-type" accessibilityRole="button" onPress={() => talk.setTypingMode(!typing)} style={styles.link}>
          <Text style={[styles.linkText, { color: colors.text }]}>{sx.typeIt}</Text>
        </Pressable>
        <View style={styles.micBox}>
          <Pressable
            testID="speech-talk-mic"
            accessibilityRole="button"
            accessibilityLabel={micText}
            accessibilityState={{ busy: phase === 'thinking' }}
            onPress={talk.micTap}
            style={[styles.mic, { backgroundColor: phase === 'listening' ? colors.danger : colors.tint, opacity: phase === 'thinking' ? 0.6 : 1 }]}
          >
            <Text style={styles.micIcon}>🎤</Text>
          </Pressable>
          <Text testID="speech-talk-mic-label" style={[styles.micLabel, { color: colors.text }]}>{micText}</Text>
        </View>
        <Pressable testID="speech-talk-end" accessibilityRole="button" onPress={() => void talk.finish()} style={styles.link}>
          <Text style={[styles.linkText, { color: colors.text }]}>{sx.end}</Text>
        </Pressable>
      </View>
    </View>
  );

  return (
    <GameFrame testID="speech-talk-screen" target={target} currentCard="speech-talk" hideLevelCounter top={top} footer={footer} scrollKey={turns.length}>
      <View style={styles.box}>
        {turns.map((turn, i) => {
          const mine = turn.who === 'me';
          const hide = blind && !mine && !peek.has(i);
          const Bubble = blind && !mine ? Pressable : View;
          return (
            <View key={`${turn.at}-${i}`} style={mine ? styles.rowMe : styles.rowAi}>
              <Bubble
                testID={mine ? 'speech-talk-bubble-me' : 'speech-talk-bubble-ai'}
                {...(blind && !mine ? { accessibilityRole: 'button' as const, onPress: () => peekAt(i) } : {})}
                style={[styles.bubble, themedEdgeStyle(g), { borderColor: colors.border, backgroundColor: mine ? colors.tint : colors.card }]}
              >
                <Text style={[styles.bubbleText, { color: mine ? colors.onTint : colors.text }]}>
                  {mine ? turn.text : hide ? sx.hidden : withMark(turn.text, !blind && turn === lastAi ? mark : undefined, colors.tint)}
                </Text>
                {!mine && (
                  <SpeakButton testID={`speech-talk-replay-${i}`} accessibilityLabel={sx.listenAgain} onPress={() => talk.replay(turn.text)} style={styles.tool} iconStyle={styles.toolIcon} />
                )}
              </Bubble>
              {!mine && !blind && turn.newWords?.map((w) => (
                <Pressable key={w.word} testID={`speech-talk-newword-${w.word}`} accessibilityRole="button" onPress={() => toggle(`${i}:${w.word}`)} style={styles.newWord}>
                  <Text style={[styles.newWordText, { color: colors.textMuted }]}>{shown.has(`${i}:${w.word}`) ? sx.meaning(w.word, w.gloss) : w.word}</Text>
                </Pressable>
              ))}
            </View>
          );
        })}
        {last?.who === 'ai' && (last.verdict === 'ok' || last.verdict === 'fix') && (
          <View
            testID={last.verdict === 'ok' ? 'speech-talk-bar-ok' : 'speech-talk-bar-fix'}
            style={[styles.bar, { backgroundColor: last.verdict === 'ok' ? colors.success : colors.warning }]}
          >
            <Text style={[styles.barText, { color: colors.onTint }]}>{last.verdict === 'ok' ? sx.barOk : sx.barFix}</Text>
          </View>
        )}
      </View>
    </GameFrame>
  );
}

const BIG = tapTarget * 1.5;

const styles = StyleSheet.create({
  top: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, paddingHorizontal: spacing.xl, paddingTop: spacing.sm, paddingBottom: spacing.md },
  backPress: { minHeight: tapTarget, minWidth: tapTarget, justifyContent: 'center' },
  backArrow: { fontSize: fontSize.xxl },
  topText: { flex: 1 },
  topTitle: { fontSize: fontSize.md, fontWeight: fontWeight.bold },
  eye: { fontSize: fontSize.xl },
  topCount: { fontSize: fontSize.sm },
  box: { marginHorizontal: spacing.xl, paddingTop: spacing.md, gap: spacing.md },
  rowAi: { alignItems: 'flex-start', gap: spacing.xs },
  rowMe: { alignItems: 'flex-end' },
  bubble: { maxWidth: '90%', borderWidth: 2, borderRadius: radius.md, padding: spacing.md, flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  bubbleText: { flexShrink: 1, fontSize: fontSize.lg },
  tool: { minHeight: tapTarget, minWidth: tapTarget, alignItems: 'center', justifyContent: 'center' },
  toolIcon: { fontSize: fontSize.lg },
  newWord: { minHeight: tapTarget, justifyContent: 'center', paddingHorizontal: spacing.sm },
  newWordText: { fontSize: fontSize.sm, textDecorationLine: 'underline' },
  bar: { borderRadius: radius.md, padding: spacing.sm, alignItems: 'center' },
  barText: { fontSize: fontSize.md, fontWeight: fontWeight.bold },
  footer: { paddingHorizontal: spacing.xl, paddingVertical: spacing.sm, gap: spacing.sm },
  errRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.sm },
  errCat: { flex: 1 },
  errText: { flex: 1, fontSize: fontSize.sm, fontWeight: fontWeight.semibold },
  typeRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  typeField: { flex: 1 },
  small: { minHeight: tapTarget, borderRadius: radius.md, borderWidth: 2, paddingHorizontal: spacing.md, alignItems: 'center', justifyContent: 'center' },
  smallText: { fontSize: fontSize.md, fontWeight: fontWeight.semibold },
  controls: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  link: { minHeight: tapTarget, minWidth: tapTarget, justifyContent: 'center' },
  linkText: { fontSize: fontSize.md, fontWeight: fontWeight.semibold },
  micBox: { alignItems: 'center', gap: spacing.xs },
  mic: { width: BIG, height: BIG, borderRadius: radius.full, alignItems: 'center', justifyContent: 'center' },
  micIcon: { fontSize: fontSize.xxl },
  micLabel: { fontSize: fontSize.sm, fontWeight: fontWeight.semibold, textTransform: 'uppercase' },
});
