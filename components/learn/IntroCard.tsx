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
import { SkinSpeakLabel } from '@/components/skins/Slots';
import { styles as pcicStyles } from './pcicStyles';

type ColorScheme = (typeof Colors)['light'];

type Props = {
  sides: IntroSides;
  /** The language the word is in: the voice of both speaker buttons. */
  target: Lang;
  colors: ColorScheme;
  onLearned: () => void;
  onNotYet: () => void;
  /** The docked bar's measured height, as on the typing card. */
  onDockHeight: (h: number) => void;
  dockH: number;
  dockLift?: number;
};

// The A1 beginner intro card: a new word shown in three sides by tapping (the word, then its meaning, then an example
// with a sound and the picture if there is one), and only on the last side "I learned it" / "Not yet". It owns only
// which side is open; the session decides what the two buttons do. The parent keys it per card, so a card that comes
// back (or a return to the tab) starts at side 1 again.
export default function IntroCard({ sides, target, colors, onLearned, onNotYet, onDockHeight, dockH, dockLift = 0 }: Props) {
  const s = t();
  const [side, setSide] = useState<1 | 2 | 3>(1);
  const next = () => setSide((n) => (n === 1 ? 2 : 3));
  const locale = speechLang(target);
  const last = side === 3;
  return (
    <>
      <ScrollView
        style={[pcicStyles.cardScroll, { marginBottom: dockH + dockLift }]}
        contentContainerStyle={pcicStyles.cardScrollContent}
      >
        <CardShell compact colors={colors} chip={s.pcic.newBadge} chipTone="new" onPress={last ? undefined : next}>
          <View style={pcicStyles.wordRow}>
            <Text testID="intro-word" style={[styles.word, { color: colors.text }]}>{sides.word}</Text>
            <View style={{ alignItems: 'center' }}>
              <SpeakButton testID="intro-speak-word" onPress={() => speak(sides.word, locale)} style={pcicStyles.speakBtn} iconStyle={pcicStyles.speakIcon} />
              <SkinSpeakLabel />
            </View>
          </View>
          {side >= 2 && (
            <Text testID="intro-translation" style={[styles.translation, { color: colors.text }]}>{sides.translation}</Text>
          )}
          {last && <CardNote image={sides.image} colors={colors} />}
          {last && sides.example && (
            <View style={styles.exampleBlock}>
              <View style={pcicStyles.wordRow}>
                <Text testID="intro-example" style={[styles.example, { color: colors.text }]}>{sides.example.text}</Text>
                <SpeakButton
                  testID="intro-speak-example"
                  onPress={() => speak(sides.example!.text, locale, { gender: speakerGenderFor(sides.word, locale) })}
                  style={pcicStyles.speakBtn}
                  iconStyle={pcicStyles.speakIcon}
                />
              </View>
              <Text testID="intro-example-translation" style={[pcicStyles.hintText, { color: colors.tabIconDefault }]}>{sides.example.translation}</Text>
            </View>
          )}
        </CardShell>
      </ScrollView>
      {last ? (
        <DockedAction
          testID="intro-learned"
          label={`✓ ${s.pcic.introLearned}`}
          tone="check"
          onPress={onLearned}
          secondary={{ label: s.pcic.introNotYet, testID: 'intro-not-yet', onPress: onNotYet }}
          bottom={dockLift}
          colors={colors}
          onHeight={onDockHeight}
        />
      ) : (
        <DockedAction testID="intro-next" tone="next" onPress={next} bottom={dockLift} colors={colors} onHeight={onDockHeight} />
      )}
    </>
  );
}

const styles = StyleSheet.create({
  word: { ...rowText.centered, fontSize: 36, fontWeight: '700', textAlign: 'center' },
  translation: { fontSize: 24, textAlign: 'center', marginTop: 12, marginBottom: 8 },
  exampleBlock: { marginTop: 12, alignItems: 'center' },
  example: { ...rowText.centered, fontSize: 18, lineHeight: 26, textAlign: 'center' },
});
