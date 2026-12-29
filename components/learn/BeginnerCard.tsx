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
import NightWordCard from '@/components/learn/NightWordCard';
import LineWordCard from '@/components/learn/LineWordCard';
import SweetWordCard from '@/components/learn/SweetWordCard';
import FolkWordCard from '@/components/learn/FolkWordCard';
import RaceWordCard from '@/components/learn/RaceWordCard';
import RadioWordCard from '@/components/learn/RadioWordCard';
import { useSkin } from '@/lib/useSkin';
import { useColumnWidth, useWideLayout } from '@/lib/useWideLayout';
import { useGrammarColors } from '@/lib/grammarColors';
import WebSoundHint from '@/components/learn/WebSoundHint';
import WordMeaning from '@/components/learn/WordMeaning';
import { SkinSpeakLabel } from '@/components/skins/Slots';
import { styles as pcicStyles } from './pcicStyles';

type ColorScheme = (typeof Colors)['light'];

type Props = {
  sides: IntroSides;
  /** The card's id: the four looks pick the word's picture by it. */
  itemId?: string;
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

// The A1 beginner card (Learn tab): ONE side, nothing to tap through. The word to learn large with its speaker, its
// meaning under it, the picture when the card has one, the example sentence with its speaker and its translation
// under it, and "I learned it" / "Not yet". The session reads the word and then the example aloud on entry and decides
// what the two buttons do (lib/learn/usePcicSession.ts). It replaces the three-side IntroCard in the Learn tab.
export default function BeginnerCard({ sides, itemId, target, colors, onLearned, onNotYet, onDockHeight, dockH, dockLift = 0 }: Props) {
  const s = t();
  const locale = speechLang(target);
  const g = useGrammarColors();
  const { look } = useSkin().skin;
  // Wide window: the picture and the card side by side; One line's red line runs across the whole content area.
  const wide = useWideLayout();
  useColumnWidth(wide ? (look === 'line' ? 'full' : 960) : null);
  const dock = (
    <DockedAction
      testID="intro-learned"
      label={g.soft ? s.pcic.introLearned : `✓ ${s.pcic.introLearned}`}
      pair={!!g.soft}
      tone="check"
      onPress={onLearned}
      secondary={{ label: s.pcic.introNotYet, testID: 'intro-not-yet', onPress: onNotYet }}
      bottom={dockLift}
      colors={colors}
      onHeight={onDockHeight}
      inline={wide}
    />
  );
  return (
    <>
      <ScrollView
        // One line: the picture runs to the screen's edges, over the page's padding.
        style={[pcicStyles.cardScroll, { marginBottom: wide ? 0 : dockH + dockLift }, look === 'line' && styles.bleed]}
        contentContainerStyle={[pcicStyles.cardScrollContent, wide && pcicStyles.wideContent]}
      >
        {look === 'line' ? (
          <LineWordCard sides={sides} itemId={itemId} target={target} colors={colors} g={g} />
        ) : look === 'sweet' ? (
          <SweetWordCard sides={sides} itemId={itemId} target={target} colors={colors} g={g} />
        ) : look === 'radio' ? (
          <RadioWordCard sides={sides} itemId={itemId} target={target} colors={colors} g={g} />
        ) : look === 'race' ? (
          <RaceWordCard sides={sides} itemId={itemId} target={target} colors={colors} g={g} />
        ) : look === 'folk' ? (
          <FolkWordCard sides={sides} itemId={itemId} target={target} colors={colors} g={g} />
        ) : g.soft ? (
          <NightWordCard sides={sides} itemId={itemId} target={target} colors={colors} g={g} />
        ) : (
        <View style={wide && pcicStyles.wideBox}>
        <CardShell compact colors={colors} chip={s.pcic.newWord} chipTone="new">
          <View style={pcicStyles.wordRow}>
            <Text testID="intro-word" style={[styles.word, { color: colors.text }]}>{sides.word}</Text>
            <View style={{ alignItems: 'center' }}>
              <SpeakButton testID="intro-speak-word" onPress={() => speak(sides.word, locale)} style={pcicStyles.speakBtn} iconStyle={pcicStyles.speakIcon} />
              <SkinSpeakLabel />
            </View>
          </View>
          <WordMeaning text={sides.translation} style={[styles.source, { color: colors.text }]} />
          <WebSoundHint texts={{ [target]: sides.word }} color={colors.warning} />
          <CardNote image={sides.image} colors={colors} />
          {sides.example && (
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
        </View>
        )}
        {wide && dock}
      </ScrollView>
      {!wide && dock}
    </>
  );
}

const styles = StyleSheet.create({
  bleed: { width: 'auto', marginHorizontal: -20 },
  source: { fontSize: 20, textAlign: 'center', marginTop: 8 },
  word: { ...rowText.centered, fontSize: 36, fontWeight: '700', textAlign: 'center' },
  exampleBlock: { marginTop: 12, alignItems: 'center' },
  example: { ...rowText.centered, fontSize: 18, lineHeight: 26, textAlign: 'center' },
});
