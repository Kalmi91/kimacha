import { useCallback, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { Text } from '@/components/KText';
import Colors from '@/constants/Colors';
import { fontSize, fontWeight, radius, spacing, tapTarget } from '@/constants/Theme';
import { themedEdgeStyle } from '@/components/grammar/Themed';
import GameFrame from '@/components/practice/GameFrame';
import SpeechTalkChat from '@/components/speech/SpeechTalkChat';
import SpeechTalkEnd from '@/components/speech/SpeechTalkEnd';
import SpeechTalkStart from '@/components/speech/SpeechTalkStart';
import type { PcicTarget } from '@/data/pcic';
import { getDb } from '@/lib/database';
import { useGrammarColors } from '@/lib/grammarColors';
import { t } from '@/lib/i18n';
import { pairOf, type Lang } from '@/lib/languagePair';
import { loadConsent, loadTalkPrefs, loadTalkState, saveConsent } from '@/lib/speech/talk/store';
import type { TalkFocus } from '@/lib/speech/talk/types';
import { useTalk } from '@/lib/speech/talk/useTalk';
import ScreenFeedback from '@/lib/screenFeedback';
import { useLoadOnMount } from '@/lib/useLoadOnMount';
import { useTheme } from '@/lib/ThemeContext';

// The AI conversation of the Speak tab: the one-time notice (S2), the start (S3), the conversation (S4) and the end (S5). A saved
// conversation younger than 12 hours opens straight on S4. The logic is lib/speech/talk (engine, call, store), the hook useTalk
// orders its side effects; nothing here touches the learning data.

type Screen = 'loading' | 'consent' | 'start' | 'chat';

interface Props {
  target: PcicTarget;
  source: Lang;
  onBack: () => void;
}

export default function SpeechTalk({ target, source, onBack }: Props) {
  const { theme } = useTheme();
  const colors = Colors[theme];
  const g = useGrammarColors();
  const sx = t().speechTalk;
  const talk = useTalk({ target, source });
  const { resume } = talk;
  const [screen, setScreen] = useState<Screen>('loading');
  const [focus, setFocus] = useState<TalkFocus>('mixed');
  const [adult, setAdult] = useState(false);

  const load = useCallback(async () => {
    const db = getDb();
    const saved = await loadTalkState(db, Date.now());
    if (saved) {
      setFocus(saved.focus);
      setScreen('chat');
      await resume(saved);
      return;
    }
    setFocus((await loadTalkPrefs(db)).focus);
    setScreen((await loadConsent(db)) ? 'start' : 'consent');
  }, [resume]);
  useLoadOnMount(load);

  if (talk.result) return <SpeechTalkEnd target={target} log={talk.result.log} onBack={onBack} />;
  if (screen === 'loading') return <ScreenFeedback placement="header" level="-" languagePair={pairOf(target)} currentCard="speech-talk-start" />;

  if (screen === 'consent') {
    return (
      <GameFrame
        testID="speech-talk-consent-screen"
        target={target}
        currentCard="speech-talk-consent"
        hideLevelCounter
        dock={{
          testID: 'speech-talk-consent-next',
          tone: 'next',
          label: sx.next,
          disabled: !adult,
          onPress: () => {
            void saveConsent(getDb());
            setScreen('start');
          },
        }}
      >
        <View style={styles.box}>
          <Text testID="speech-talk-consent" style={[styles.text, { color: colors.text }]}>{sx.consent}</Text>
          <Pressable
            testID="speech-talk-adult"
            accessibilityRole="checkbox"
            accessibilityState={{ checked: adult }}
            onPress={() => setAdult((v) => !v)}
            style={[styles.check, themedEdgeStyle(g), { borderColor: colors.border, backgroundColor: adult ? colors.tint : colors.card }]}
          >
            <Text style={[styles.checkText, { color: adult ? colors.onTint : colors.text }]}>{`${adult ? '☑' : '☐'} ${sx.consentCheck}`}</Text>
          </Pressable>
        </View>
      </GameFrame>
    );
  }

  if (screen === 'start') {
    return (
      <SpeechTalkStart
        target={target}
        focus={focus}
        onFocus={setFocus}
        onStart={() => {
          setScreen('chat');
          void talk.begin(focus);
        }}
        onBack={onBack}
      />
    );
  }

  return <SpeechTalkChat target={target} focus={talk.state?.focus ?? focus} talk={talk} onBack={onBack} />;
}

const styles = StyleSheet.create({
  box: { marginHorizontal: spacing.xl, paddingTop: spacing.lg, gap: spacing.lg },
  text: { fontSize: fontSize.lg },
  check: { minHeight: tapTarget, borderRadius: radius.md, borderWidth: 2, justifyContent: 'center', paddingHorizontal: spacing.md },
  checkText: { fontSize: fontSize.lg, fontWeight: fontWeight.semibold },
});
