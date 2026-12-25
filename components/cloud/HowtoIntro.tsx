import React, { useEffect, useRef, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View, useWindowDimensions, type TextStyle, type ViewStyle } from 'react-native';

import { Text } from '@/components/KText';
import { LineIcon } from '@/components/SpeakButton';
import TroubleCat from '@/components/TroubleCat';
import { STAGE_CONTENT, stageTitle } from '@/components/StartStage';
import GateLanguages from '@/components/cloud/GateLanguages';
import { ActionButton, TitleText } from '@/components/grammar/Themed';
import type { BrutalFill } from '@/components/grammar/Brutal';
import Colors from '@/constants/Colors';
import { fontSize, fontWeight, lineHeight, radius, spacing, tapTarget } from '@/constants/Theme';
import { howtoSources } from '@/lib/cloud/howto';
import { useGrammarColors } from '@/lib/grammarColors';
import { currentLanguage, t } from '@/lib/i18n';
import { pairOf } from '@/lib/languagePair';
import ScreenFeedback from '@/lib/screenFeedback';
import { useTheme } from '@/lib/ThemeContext';
import { useWideLayout, wideZoom } from '@/lib/useWideLayout';

const PLAY_ICON = { ios: 'play.fill', android: 'play_arrow', web: 'play_arrow' } as const;
// On the dimmed poster, the same in every theme.
const POSTER_LIGHT = 'white';
const POSTER_DARK = 'black';

function HowtoButton({ testID, label, onPress, fill }: { testID?: string; label: string; fill?: BrutalFill; onPress: () => void }) {
  const { theme } = useTheme();
  const colors = Colors[theme];
  return (
    <ActionButton
      testID={testID}
      label={label}
      onPress={onPress}
      fill={fill}
      brutalStyle={styles.button}
      classicStyle={[styles.button, styles.classicButton, { backgroundColor: colors.tint }]}
      classicTextStyle={[styles.classicButtonText, { color: colors.onTint }]}
    />
  );
}

// onSignIn: a visitor who already has an account (another device) goes to the welcome screen's Sign in from here
export default function HowtoIntro({ onDone, onSignIn, onLanguage }: { onDone: () => void; onSignIn: () => void; onLanguage: (code: string) => void }) {
  // the gate has set the language already (gateLanguage), and mounts this screen again when the visitor picks another
  const src = howtoSources(currentLanguage());
  const { cloud: s, trouble } = t();
  const { theme } = useTheme();
  const g = useGrammarColors();
  const { width, height } = useWindowDimensions();
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const [playing, setPlaying] = useState(false);
  const [failed, setFailed] = useState(false);
  // A laptop window: the video on the left, as tall as the window allows, the title and the buttons beside it. All of them
  // keep their place in the tree, so a resize does not stop the video.
  const wide = useWideLayout();
  const zoom = web({ zoom: wideZoom(width, height, 'full') });
  // on a phone the language row's height comes off the video, so Skip stays on a small screen
  const videoWidth = Math.max(0, wide ? Math.min(width * 0.36, (height - WIDE_MARGIN * 2) * 9 / 16) : Math.min(width - spacing.xl * 2, (height * 0.7 - tapTarget - spacing.md) * 9 / 16));

  useEffect(() => {
    const video = videoRef.current;
    return () => video?.pause();
  }, [failed]);

  const play = () => {
    setPlaying(true);
    void videoRef.current?.play().catch(() => {
      // The controls stay visible so the visitor can retry a blocked play.
    });
  };

  // back to the poster with the Play button, on a new video element
  const retry = () => {
    setPlaying(false);
    setFailed(false);
  };

  return (
    <View testID="howto-screen" style={[styles.container, { backgroundColor: Colors[theme].background }]}>
      <ScrollView contentContainerStyle={[styles.scroll, wide && WIDE_GRID]}>
        <GateLanguages onChoose={onLanguage} style={wide && [WIDE_LANGUAGES, zoom]} />
        <TitleText variant="title" style={[styles.title, { color: g.ink }, wide && [stageTitle, WIDE_TITLE, zoom as TextStyle]]}>{s.howtoTitle}</TitleText>
        {/* the cat takes the place of the video: under it, it pushed Skip off a small screen */}
        {failed ? (
          <View style={[styles.failed, wide && WIDE_VIDEO]}>
            <TroubleCat testID="howto-failed" detail={s.howtoFailed} strings={trouble} />
            <HowtoButton testID="howto-retry" label={trouble.retry} onPress={retry} />
          </View>
        ) : (
          <View testID="howto-video" style={[{ width: videoWidth, aspectRatio: 9 / 16 }, wide && WIDE_VIDEO, wide && styles.wideFrame]}>
            {React.createElement('video', {
              ref: videoRef,
              src: src.video,
              poster: src.poster,
              preload: 'none',
              playsInline: true,
              crossOrigin: 'anonymous',
              controls: playing,
              onEnded: onDone,
              onError: () => setFailed(true),
              style: { width: '100%', height: '100%', objectFit: 'contain', backgroundColor: 'black' },
            }, src.track ? React.createElement('track', {
              kind: 'subtitles',
              default: true,
              src: src.track.src,
              srcLang: src.track.srclang,
              label: src.lang,
            }) : null)}
            {!playing ? (
              <Pressable testID="howto-play" accessibilityRole="button" accessibilityLabel={`${s.howtoPlay}, ${src.length}`} style={styles.playOverlay} onPress={play}>
                <View style={styles.playCircle}>
                  <LineIcon name={PLAY_ICON} color={POSTER_DARK} size={48} />
                </View>
                <Text style={styles.playLabel}>{s.howtoPlay}</Text>
                <Text style={styles.playLabel}>{src.length}</Text>
              </Pressable>
            ) : null}
          </View>
        )}
        <View style={[styles.buttons, wide && [WIDE_BUTTONS, zoom]]}>
          <HowtoButton testID="howto-skip" label={playing && !failed ? s.howtoContinue : s.howtoSkip} fill={wide ? 'a' : undefined} onPress={onDone} />
          <HowtoButton testID="howto-signin" label={s.welcomeSignIn} fill={wide ? 'paper' : undefined} onPress={onSignIn} />
        </View>
      </ScrollView>
      <ScreenFeedback level="-" languagePair={pairOf('es')} currentCard="cloud-howto" />
    </View>
  );
}

const WIDE_MARGIN = 48;
// CSS grid is react-native-web's; RN's types do not have it.
const web = (style: object) => style as unknown as ViewStyle;
const WIDE_GRID = web({ display: 'grid', gridTemplateColumns: `auto minmax(0, ${STAGE_CONTENT * 1.4}px)`, gridTemplateRows: '1fr auto auto 1fr', columnGap: 88, rowGap: 28, alignItems: 'stretch', justifyContent: 'center', padding: WIDE_MARGIN, paddingTop: WIDE_MARGIN });
const WIDE_VIDEO = web({ gridColumn: 1, gridRow: '1 / 5', alignSelf: 'center' });
const WIDE_LANGUAGES = web({ gridColumn: 2, gridRow: 1, alignSelf: 'end', justifyContent: 'flex-start', marginLeft: -spacing.sm });
const WIDE_TITLE: TextStyle = { ...(web({ gridColumn: 2, gridRow: 2 }) as TextStyle), fontSize: 36, lineHeight: 44 };
const WIDE_BUTTONS = web({ gridColumn: 2, gridRow: 3 });

const styles = StyleSheet.create({
  container: { flex: 1 },
  // the top padding keeps the title clear of the feedback button in the top right corner
  scroll: { flexGrow: 1, alignItems: 'center', justifyContent: 'center', padding: spacing.xl, paddingTop: spacing.xxl + spacing.xl, gap: spacing.md },
  title: { fontSize: fontSize.xl, lineHeight: lineHeight.xl, textAlign: 'center' },
  // the poster is a picture of the app's own level list: undimmed, with a plain button on it, it read as a live screen
  playOverlay: { ...StyleSheet.absoluteFill, alignItems: 'center', justifyContent: 'center', gap: spacing.sm, padding: spacing.md, backgroundColor: 'rgba(0,0,0,0.6)' },
  playCircle: { width: 80, height: 80, borderRadius: radius.full, alignItems: 'center', justifyContent: 'center', backgroundColor: POSTER_LIGHT },
  playLabel: { color: POSTER_LIGHT, fontSize: fontSize.lg, lineHeight: lineHeight.lg, fontWeight: fontWeight.bold, textAlign: 'center' },
  failed: { width: '100%', maxWidth: 360, gap: spacing.md },
  wideFrame: { borderRadius: 28, overflow: 'hidden' },
  buttons: { width: '100%', maxWidth: 360, gap: spacing.md },
  // not stretch: with a max width that starts at the left edge once the parent is wider
  button: { alignSelf: 'center', width: '100%', maxWidth: 360 },
  classicButton: { minHeight: tapTarget, borderRadius: radius.lg, alignItems: 'center', justifyContent: 'center', paddingHorizontal: spacing.xl },
  classicButtonText: { fontSize: fontSize.lg, fontWeight: fontWeight.bold },
});
