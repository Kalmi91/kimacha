import { useEffect, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { Text } from '@/components/KText';
import { router } from 'expo-router';

import Colors from '@/constants/Colors';
import { useTheme } from '@/lib/ThemeContext';
import { useGrammarColors } from '@/lib/grammarColors';
import { useLearner } from '@/lib/learner';
import { currentLanguage, t, setLanguage } from '@/lib/i18n';
import { learnLinkTarget } from '@/lib/learnLink';
import { PCIC_VIEW_LEVELS, pcicItemsForLevel, type PcicLevel, type PcicTarget } from '@/data/pcic';
import { fontSize, spacing, tapTarget } from '@/constants/Theme';
import { requestGate, useIsCloudGuest, type GateRequest } from '@/lib/cloud/guest';
import { getDb } from '@/lib/database';
import { languages, supportedPairs } from '@/lib/languages';
import { levelName, saveBand, splitBands, type PcicBand } from '@/lib/pcicBands';
import LevelRow from '@/components/LevelRow';
import PlacementEntry from '@/components/exam/PlacementEntry';
import { ActionButton } from '@/components/grammar/Themed';
import { OnboardingThemeStep } from '@/components/OnboardingSteps';
import StartStage, { STAGE_CONTENT, stageTitle } from '@/components/StartStage';
import { useColumnWidth, useWideLayout } from '@/lib/useWideLayout';
import { markLooksSheetSeen } from '@/lib/looksSheet';
import { markThanksSeen } from '@/lib/thanksPopup';

// Onboarding asks for the direction in two steps, only for the supported pairs
// (lib/languages.ts supportedPairs): "I speak" (the source: English, Español, Magyar, Deutsch), then "I learn"
// (the targets that pair list allows for that source, the other three). The first choice also decides the UI
// language (setLanguage to the source language), so the later steps already appear in it. The third question is how much the learner
// knows: after the look picker a beginner goes straight to the first word, the others to the
// placement test or the level list. An existing installation never sees this screen
// (app/_layout.tsx decides based on getOnboarding()), so the picker does not show up there.
export default function OnboardingScreen() {
  const wide = useWideLayout();
  useColumnWidth(wide ? 'full' : null);
  return (
    <StartStage>
      <OnboardingStepView wide={wide} />
    </StartStage>
  );
}

function OnboardingStepView({ wide }: { wide: boolean }) {
  const { theme, startFresh } = useTheme();
  // A new user sees the start look from the first screen on (lib/ThemeContext.tsx).
  useEffect(() => startFresh?.(), [startFresh]);
  const colors = Colors[theme];
  const g = useGrammarColors();
  // on the brutalist palette a large, uppercase, ink-coloured title.
  const welcomeStyle = [styles.welcome, { color: colors.tintText }, g.brutal && [styles.brutalWelcome, { color: g.ink }], wide && [stageTitle, styles.wideWelcome]];
  const s = t();
  // A link with ?learn= (lib/learnLink.ts) has answered both language questions.
  const [linked] = useState(() => learnLinkTarget(currentLanguage()));
  const [step, setStep] = useState<'language' | 'target' | 'know' | 'theme' | 'level'>(linked ? 'know' : 'language');
  const [source, setSource] = useState<string>(() => (linked ? currentLanguage() : 'en'));
  const [target, setTarget] = useState<PcicTarget>(linked ?? 'es');
  // Where the answer to "how much do you know" leads, after the look picker.
  const [answer, setAnswer] = useState<'new' | 'test' | 'level'>('new');
  const { previewTarget, setOnboarding, setLevel } = useLearner();
  const guest = useIsCloudGuest();
  useEffect(() => {
    if (linked) previewTarget(linked, source);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once, when the screen opens
  }, []);

  // The targets the supported pairs allow for the chosen source.
  const targetsOf = (src: string) => supportedPairs.filter(([from]) => from === src).map(([, to]) => to);

  // Step 1, "I speak": the UI language switches immediately, so the next step already comes up in it.
  const handleChooseLanguage = (chosenSource: string) => {
    setSource(chosenSource);
    setLanguage(chosenSource);
    setStep('target');
  };

  // Step 2, "I learn": the active PCIC direction switches here, so the level step reads the right deck.
  const handleChooseTarget = (chosenTarget: PcicTarget) => {
    setTarget(chosenTarget);
    previewTarget(chosenTarget, source);
    setStep('know');
  };

  const handleSelectLevel = async (level: PcicLevel, band?: PcicBand) => {
    await setOnboarding(source, target);
    await setLevel(level);
    if (band) await saveBand(getDb(), level, band);
    markThanksSeen();
    markLooksSheetSeen();
    router.replace('/(tabs)');
  };

  // Web only: the how-to video and the sign-in of someone who has an account already.
  const link = (testID: string, label: string, what: GateRequest) => (
    <Pressable testID={testID} accessibilityRole="button" style={styles.link} onPress={() => requestGate(what)}>
      <Text style={[styles.linkText, { color: colors.text }]}>{label}</Text>
    </Pressable>
  );

  if (step === 'language') {
    return (
      <View style={[styles.container, { backgroundColor: colors.background }]}>
        <View style={[styles.content, wide && styles.wideContent]}>
          <Text variant="title" style={welcomeStyle}>
            Which language do you speak? / ¿Qué idioma hablas?
          </Text>
          <View style={[styles.langButtonGroup, wide && styles.wideButtonGroup]}>
            {languages.map((lang, i) => (
              <ActionButton key={lang.code} brutalTestID={`onboarding-lang-${lang.code}`} fill={wide ? 'paper' : i % 2 === 0 ? 'a' : 'b'} label={lang.name} onPress={() => handleChooseLanguage(lang.code)} brutalStyle={wide ? styles.wideBtn : styles.brutalBtn} classicStyle={[styles.startBtn, { backgroundColor: colors.tint }]} classicTextStyle={[styles.startBtnText, { color: colors.onTint }]} />
            ))}
          </View>
          {guest ? (
            <View style={styles.links}>
              {link('onboarding-video', s.onboarding.video, 'howto')}
              {link('onboarding-signin', s.cloud.welcomeSignIn, 'choose')}
            </View>
          ) : null}
        </View>
      </View>
    );
  }

  if (step === 'target') {
    return (
      <View style={[styles.container, { backgroundColor: colors.background }]}>
        <View style={[styles.content, wide && styles.wideContent]}>
          <Text variant="title" style={welcomeStyle}>{s.onboarding.learnTitle}</Text>
          <View style={[styles.langButtonGroup, wide && styles.wideButtonGroup]}>
            {targetsOf(source).map((code, i) => (
              <ActionButton key={code} brutalTestID={`onboarding-target-${code}`} fill={wide ? 'paper' : i % 2 === 0 ? 'a' : 'b'} label={languages.find((l) => l.code === code)?.name ?? code} onPress={() => handleChooseTarget(code as PcicTarget)} brutalStyle={wide ? styles.wideBtn : styles.brutalBtn} classicStyle={[styles.startBtn, { backgroundColor: colors.tint }]} classicTextStyle={[styles.startBtnText, { color: colors.onTint }]} />
            ))}
          </View>
        </View>
      </View>
    );
  }

  if (step === 'know') {
    const answers = [
      ['new', s.onboarding.knowNew],
      ['test', s.onboarding.knowTest],
      ['level', s.onboarding.knowLevel],
    ] as const;
    return (
      <View style={[styles.container, { backgroundColor: colors.background }]}>
        <View style={[styles.content, wide && styles.wideContent]}>
          <Text variant="title" style={welcomeStyle}>{s.onboarding.knowTitle}</Text>
          <View style={[styles.langButtonGroup, styles.stretch]}>
            {answers.map(([id, label], i) => (
              <ActionButton key={id} testID={`onboarding-know-${id}`} fill={i === 0 ? 'a' : 'paper'} label={label} onPress={() => { setAnswer(id); setStep('theme'); }} brutalStyle={styles.stretch} classicStyle={[styles.startBtn, styles.stretch, { backgroundColor: colors.tint }]} classicTextStyle={[styles.startBtnText, styles.centered, { color: colors.onTint }]} />
            ))}
          </View>
        </View>
      </View>
    );
  }

  if (step === 'theme') {
    // A beginner starts at A1; the Hungarian A1 has an easy first part (lib/pcicBands.ts).
    const go = () => {
      if (answer === 'level') setStep('level');
      else if (answer === 'test') router.push('/placement');
      else void handleSelectLevel('A1', splitBands(pcicItemsForLevel('A1').map((item) => item.id)) ? 'easy' : undefined);
    };
    return <OnboardingThemeStep titleStyle={welcomeStyle} onNext={go} />;
  }

  // en-es: A1/A2/B1 (the existing "0 items = don't offer it" filter); es-en: only A1,
  // always offered, even while it is still empty (the 50 English words come later) - in that
  // case a sentence under the row says so. In en-es the selectable view levels
  // (A1/A2/B1/B2/C1), not the raw PCIC_LEVELS.
  // es-en also has A1 + A2 data, the same filter applies to both directions.
  const offered: PcicLevel[] = PCIC_VIEW_LEVELS.filter((lvl) => pcicItemsForLevel(lvl).length > 0);
  // A deck with no card at all yet (a Hungarian-source pair before its gloss is filled) still offers A1,
  // so the onboarding can finish.
  const levels: PcicLevel[] = offered.length > 0 ? offered : ['A1'];
  // The labels are in the UI language (they used to be hardcoded in English).
  const levelLabels: Record<PcicLevel, string> = {
    A1: s.pcic.levelBeginner,
    A2: s.pcic.levelElementary,
    B1: s.pcic.levelIntermediate,
    B2: s.pcic.levelUpperIntermediate,
    C1: s.pcic.levelAdvanced,
  };
  return (
    <ScrollView style={{ backgroundColor: colors.background }} contentContainerStyle={styles.scroll}>
      <View style={wide && styles.wideContent}>
      <Text variant="title" style={welcomeStyle}>{s.pcic.chooseLevel}</Text>
      {/* a visible button to the placement test above the level rows. */}
      <PlacementEntry onPress={() => router.push('/placement')} />
      {levels.map((lvl) => {
        const ids = pcicItemsForLevel(lvl).map((i) => i.id);
        const total = ids.length;
        const bands = splitBands(ids);
        // A split level (Hungarian A1 / A1+, lib/pcicBands.ts) has a row for each part.
        if (bands) {
          return (['easy', 'plus'] as const).map((band) => (
            <LevelRow
              key={`${lvl}-${band}`}
              level={lvl}
              name={levelName(lvl, band)}
              label={band === 'plus' ? s.pcic.levelBeginnerPlus : levelLabels[lvl]}
              introduced={0}
              total={bands[band].length}
              active={false}
              colors={colors}
              onPress={() => handleSelectLevel(lvl, band)}
            />
          ));
        }
        return (
          <View key={lvl}>
            <LevelRow
              level={lvl}
              label={levelLabels[lvl]}
              introduced={0}
              total={total}
              active={false}
              colors={colors}
              onPress={() => handleSelectLevel(lvl)}
            />
            {total === 0 && (
              <Text style={[styles.noWordsYet, { color: colors.tabIconDefault }]}>{s.wordList.empty}</Text>
            )}
          </View>
        );
      })}
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    justifyContent: 'center',
    padding: 24,
  },
  scroll: { flexGrow: 1, justifyContent: 'center', padding: 24 },
  content: {
    alignItems: 'center',
  },
  welcome: {
    fontSize: 18,
    fontWeight: '600',
    textAlign: 'center',
    marginBottom: 32,
    paddingHorizontal: 8,
  },
  brutalWelcome: { fontSize: 24, fontWeight: '500', textTransform: 'uppercase' },
  brutalBtn: { minWidth: 240 },
  wideContent: { width: '100%', maxWidth: STAGE_CONTENT, alignSelf: 'center', alignItems: 'stretch' },
  wideWelcome: { marginBottom: 28, paddingHorizontal: 0 },
  wideButtonGroup: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'stretch' },
  wideBtn: { flexGrow: 1, flexBasis: '45%' },
  // the two language buttons one under the other, with the existing startBtn style.
  langButtonGroup: {
    gap: 14,
    alignItems: 'center',
  },
  startBtn: {
    paddingVertical: 16,
    paddingHorizontal: 40,
    borderRadius: 14,
  },
  startBtnText: {
    color: '#FFF',
    fontSize: 18,
    fontWeight: '700',
  },
  stretch: { alignSelf: 'stretch', alignItems: 'stretch' },
  centered: { textAlign: 'center' },
  links: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', columnGap: spacing.lg, marginTop: spacing.lg },
  link: { minHeight: tapTarget, justifyContent: 'center', paddingHorizontal: spacing.sm },
  linkText: { fontSize: fontSize.md, textDecorationLine: 'underline' },
  // "no words yet" row under the empty A1 (es→en, until the English word list is ready).
  noWordsYet: {
    fontSize: 13,
    textAlign: 'center',
    marginTop: -4,
    marginBottom: 10,
  },
});
