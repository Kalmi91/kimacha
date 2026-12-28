import { useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { Text } from '@/components/KText';

import Colors from '@/constants/Colors';
import { speak, speakerGenderFor } from '@/lib/speech';
import { speechLang } from '@/lib/languages';
import { t } from '@/lib/i18n';
import type { Lang } from '@/lib/languagePair';
import type { IntroSides } from '@/lib/learn/introCard';
import SpeakButton from '@/components/SpeakButton';
import CardShell from '@/components/learn/CardShell';
import CardNote from '@/components/learn/CardNote';
import { rowText } from '@/components/learn/wordCardParts';
import DockedAction from '@/components/learn/DockedAction';
import { useSkin } from '@/lib/useSkin';
import { useWideLayout } from '@/lib/useWideLayout';
import { SkinSpeakLabel } from '@/components/skins/Slots';
import { styles as pcicStyles } from './pcicStyles';

type ColorScheme = (typeof Colors)['light'];

type Props = {
  sides: IntroSides;
  /** The language the word is in: the voice of the reveal and of the speaker buttons. */
  target: Lang;
  colors: ColorScheme;
  /** "I knew it" (true) or "I didn't" (false). */
  onAnswer: (knew: boolean) => void;
  onDockHeight: (h: number) => void;
  dockH: number;
  dockLift?: number;
};

// The A1 next-day recall card (Learn tab): a word that came through the matching window yesterday is shown in the
// learner's own language only (the word, the picture when the card has one, the example sentence in that language). "Reveal"
// shows the word and its example in the target language and reads the word aloud; then "I knew it" (the word goes to the
// same day's typing) or "I didn't" (back to the matching window). The session decides what the buttons do
// (lib/learn/usePcicSession.ts). The parent keys it per word, so the next word starts hidden.
export default function RecallCard({ sides, target, colors, onAnswer, onDockHeight, dockH, dockLift = 0 }: Props) {
  const wide = useWideLayout();
  const { look } = useSkin().skin;
  const s = t();
  const locale = speechLang(target);
  const [revealed, setRevealed] = useState(false);
  const reveal = () => {
    setRevealed(true);
    speak(sides.word, locale);
  };
  const dock = revealed ? (
    <DockedAction
      testID="recall-knew"
      label={`✓ ${s.pcic.recallKnew}`}
      tone="check"
      onPress={() => onAnswer(true)}
      secondary={{ label: s.pcic.recallDidnt, testID: 'recall-didnt', onPress: () => onAnswer(false) }}
      bottom={dockLift}
      inline={wide}
      colors={colors}
      onHeight={onDockHeight}
    />
    ) : (
    <DockedAction testID="recall-reveal" label={s.pcic.recallReveal} tone="next" onPress={reveal} bottom={dockLift} inline={wide} colors={colors} onHeight={onDockHeight} />
      );
  return (
    <>
      <ScrollView
        style={[pcicStyles.cardScroll, { marginBottom: wide ? 0 : dockH + dockLift }]}
        contentContainerStyle={[pcicStyles.cardScrollContent, wide && pcicStyles.wideContent]}
      >
        <View style={wide && (look ? pcicStyles.wideCard : pcicStyles.wideBox)}>
        <CardShell compact colors={colors}>
          <Text testID="recall-source" style={[styles.source, { color: colors.text }]}>{sides.translation}</Text>
          <CardNote image={sides.image} colors={colors} />
          {sides.example && (
            <Text testID="recall-source-example" style={[pcicStyles.hintText, styles.sourceExample, { color: colors.tabIconDefault }]}>{sides.example.translation}</Text>
          )}
          {revealed && (
            <View style={styles.revealBlock}>
              <View style={pcicStyles.wordRow}>
                <Text testID="recall-word" style={[styles.word, { color: colors.text }]}>{sides.word}</Text>
                <View style={{ alignItems: 'center' }}>
                  <SpeakButton testID="recall-speak-word" onPress={() => speak(sides.word, locale)} style={pcicStyles.speakBtn} iconStyle={pcicStyles.speakIcon} />
                  <SkinSpeakLabel />
                </View>
              </View>
              {sides.example && (
                <View style={pcicStyles.wordRow}>
                  <Text testID="recall-example" style={[styles.example, { color: colors.text }]}>{sides.example.text}</Text>
                  <SpeakButton
                    testID="recall-speak-example"
                    onPress={() => speak(sides.example!.text, locale, { gender: speakerGenderFor(sides.word, locale) })}
                    style={pcicStyles.speakBtn}
                    iconStyle={pcicStyles.speakIcon}
                  />
                </View>
              )}
            </View>
          )}
        </CardShell>
        </View>
        {wide && dock}
      </ScrollView>
      {!wide && dock}
    </>
  );
}

const styles = StyleSheet.create({
  source: { fontSize: 32, fontWeight: '700', textAlign: 'center', marginBottom: 8 },
  sourceExample: { textAlign: 'center', marginTop: 12 },
  revealBlock: { marginTop: 16, alignItems: 'center', gap: 8 },
  word: { ...rowText.centered, fontSize: 36, fontWeight: '700', textAlign: 'center' },
  example: { ...rowText.centered, fontSize: 18, lineHeight: 26, textAlign: 'center' },
});
