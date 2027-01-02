import { useEffect, useState } from 'react';
import { Platform, StyleSheet, View } from 'react-native';
import { useFonts } from 'expo-font';
import { Stack, ThemeProvider as NavThemeProvider, DarkTheme, DefaultTheme, router, usePathname, useSegments, type ErrorBoundaryProps } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import 'react-native-reanimated';

import { bottomGutter } from '@/lib/bottomGutter';
import Colors, { isDarkTheme } from '@/constants/Colors';
import { FONT_FILES } from '@/constants/Fonts';
import { startBoardSync } from '@/lib/cloud/boardSync';
import { getDb } from '@/lib/database';
import { initI18n, setLanguage, subscribeLanguage } from '@/lib/i18n';
import { FORCED_PAIR, needsPairCorrection } from '@/lib/languages';
import { watchDailyReminder } from '@/lib/dailyReminder';
import { LearnerProvider, LearnerStore, useLearner, type LearnerState } from '@/lib/learner';
import { wantMaria, watchMariaTaps } from '@/lib/speech/chat/tap';
import { talkAvailable } from '@/lib/speech/talk/config';
import { ThemeProvider, useTheme } from '@/lib/ThemeContext';
import { useGrammarColors } from '@/lib/grammarColors';
import { useSkin } from '@/lib/useSkin';
import { brutalHeaderOptions } from '@/lib/brutalHeader';
import { startUsageTimer, stopUsageTimer, noteInteraction } from '@/lib/usageTimer';
import { touchCountsAsLearning } from '@/lib/usageRoutes';
import { sectionOf } from '@/lib/usageSections';
import { noteSpeechTouch, watchAppStateForSpeech } from '@/lib/speech';
import { applyWebTestParams, getWebTestParams } from '@/lib/webTestHooks';
import { useAppResume } from '@/lib/useAppResume';
import CloudGate from '@/components/cloud/CloudGate';
import UsageToast from '@/components/UsageToast';
import LoadingCat from '@/components/LoadingCat';
import StatusBarStrip from '@/components/StatusBarStrip';
import SpeechFeedback from '@/components/SpeechFeedback';
import HuAccentIntro from '@/components/HuAccentIntro';
import ThanksPopup from '@/components/ThanksPopup';
import LooksSheet from '@/components/LooksSheet';
import SelfUpdateSheet from '@/components/SelfUpdateSheet';
import { selfUpdateAvailable } from '@/lib/selfUpdate';
import { isLooksSheetDue } from '@/lib/looksSheet';
import { thanksDue } from '@/lib/thanksPopup';
import LearnTip from '@/components/learn/LearnTip';
import { ScreenFeedbackFrame } from '@/lib/screenFeedback';
import { ColumnFrame } from '@/components/WideColumn';
import AppErrorBoundary from '@/components/AppErrorBoundary';
import TroubleScreen from '@/components/TroubleScreen';
import { collectProcessExits, installErrorLogging, logError } from '@/lib/appDiagnostics';
import { sendCrashReports } from '@/lib/crashReport';
import { noteScreen, setStepsLearner, startSteps, stepsPossible } from '@/lib/steps';
import StepsSheet from '@/components/StepsSheet';

export function ErrorBoundary(props: ErrorBoundaryProps) {
  useEffect(() => { logError('render-error', props.error); }, [props.error]);
  return (
    <AppErrorBoundary plain>
      <TroubleScreen onRetry={() => void props.retry()} />
    </AppErrorBoundary>
  );
}

installErrorLogging();
SplashScreen.preventAutoHideAsync();
initI18n();

function RootLayout() {
  const [loaded, error] = useFonts({
    ...FONT_FILES,
  });
  const [themeReady, setThemeReady] = useState(false);
  const [onboardingDone, setOnboardingDone] = useState<boolean | null>(null);
  // The learner's settings (direction, level, switches); the startup check below fills the direction in.
  const [learner] = useState(() => new LearnerStore());
  // The Settings direction-switch row calls setLanguage(), which bumps a version number here; the number is the key of <RootLayoutNav> below,
  // so on a switch the whole navigation tree (including the tab labels) is re-rendered
  // fresh, not just the focused screen.
  const [langVersion, setLangVersion] = useState(0);

  useEffect(() => { void collectProcessExits().then(sendCrashReports); }, []);

  useEffect(() => {
    if (error) throw error;
  }, [error]);

  useEffect(() => subscribeLanguage(() => setLangVersion((v) => v + 1)), []);

  // The weekly leaderboard push (lib/cloud/boardSync.ts); it sends nothing until the learner has joined it.
  useEffect(() => startBoardSync(), []);

  // Which screens and tasks learners get stuck on (lib/steps.ts).
  const pathname = usePathname();
  useEffect(() => startSteps(), []);
  useEffect(() => {
    if (onboardingDone !== null) noteScreen(pathname);
  }, [pathname, onboardingDone]);
  useEffect(() => {
    // until the level is read, the store holds a default
    const tell = ({ source, target, level, hasLevel }: LearnerState) => hasLevel && source && setStepsLearner(source, target, level);
    const stop = learner.subscribe(() => tell(learner.getState()));
    if (onboardingDone && stepsPossible()) void learner.refresh(['hasLevel', 'level']).then(tell, () => {});
    return stop;
  }, [learner, onboardingDone]);

  // On a cold start it returns to the last used tab / lesson (lib/useAppResume.ts).
  const resume = useAppResume(onboardingDone);

  useEffect(() => {
    async function check() {
      const db = getDb();
      // Web test hook (scripts/ui-overlap.mjs): only from web URL parameters, null on native.
      const testParams = getWebTestParams();
      if (testParams) await applyWebTestParams(db, testParams);
      // Reading the direction also sets the PCIC tab's active direction to the stored
      // target, not always en-es (the store calls data/pcic.ts setPcicTarget).
      let result = await learner.refresh(['direction']);
      // An install whose stored pair is not one of the supported pairs (lib/languages.ts supportedPairs: all
      // 12 ordered pairs of en / es / hu / de), e.g. a language that no longer exists, is corrected to en-es
      // here, silently, at startup; its old DB rows stay, they are just no longer the active pair.
      if (result.onboarded && needsPairCorrection({ source: result.source!, target: result.target })) {
        await learner.setOnboarding(FORCED_PAIR.source, FORCED_PAIR.target);
        result = await learner.refresh(['direction']);
      }
      if (result.onboarded) setLanguage(result.source!);
      setOnboardingDone(result.onboarded);
    }
    if (loaded) check();
  }, [loaded, learner]);

  useEffect(() => {
    if (loaded && onboardingDone !== null && themeReady) {
      SplashScreen.hideAsync();
      if (!onboardingDone) {
        router.replace('/onboarding');
      }
    }
  }, [loaded, onboardingDone, themeReady]);

  if (!loaded || onboardingDone === null) {
    return null;
  }

  return (
    <LearnerProvider store={learner}>
      <ThemeProvider onReady={() => setThemeReady(true)} newVisitor={!onboardingDone}>
        {/* `returning`: onboarded already when the app started, so someone who used it before. */}
        <RootLayoutNav key={langVersion} returning={onboardingDone} resumeSettled={resume.settled} arrived={resume.arrived} />
      </ThemeProvider>
    </LearnerProvider>
  );
}

// Web only: the cloud sign-in gate sits above the whole tree, so the tree (and its DB start-up) mounts only after the
// saved progress is loaded.
function WebRoot() {
  return (
    <CloudGate>
      <RootLayout />
    </CloudGate>
  );
}

export default function AppRoot() {
  return (
    <AppErrorBoundary>
      {Platform.OS === 'web' ? <WebRoot /> : <RootLayout />}
    </AppErrorBoundary>
  );
}

// María's notification: a tap opens her chat on the Speak tab; a pair without Spanish drops what was planned.
function MariaTaps() {
  const { target } = useLearner();
  useEffect(
    () =>
      watchMariaTaps(getDb(), () => {
        wantMaria();
        if (router.canDismiss?.()) router.dismissAll();
        router.navigate('/speak');
      }),
    [],
  );
  useEffect(() => {
    // eslint-disable-next-line @typescript-eslint/no-require-imports -- loaded only when there is something to cancel
    if (target !== 'es') void (require('@/lib/speech/chat/notify') as typeof import('@/lib/speech/chat/notify')).cancelMaria();
  }, [target]);
  return null;
}

function RootLayoutNav({ returning, resumeSettled, arrived }: { returning: boolean; resumeSettled: boolean; arrived: boolean }) {
  // Closing the thank-you popup renders this again, so the looks sheet can follow it.
  const [, setThanksClosed] = useState(false);
  const { theme } = useTheme();
  const g = useGrammarColors();
  const { skin } = useSkin();
  // Screens that run under the system navigation bar get the
  // gap in one place, not as a per-screen patch (lib/bottomGutter.ts).
  const insets = useSafeAreaInsets();
  const segments = useSegments();
  const gutter = bottomGutter(segments as string[], insets.bottom);
  const navTheme = isDarkTheme(theme) ? DarkTheme : DefaultTheme;

  // Active-usage timer runs for the whole app lifetime; noteInteraction() is
  // wired at the root via a capture-phase touch responder below, so no
  // individual screen/handler needs to be patched.
  useEffect(() => {
    startUsageTimer();
    // The TTS engine stops when switching to the background / foreground, so it does not get stuck.
    const unwatchSpeech = watchAppStateForSpeech();
    const unwatchReminder = watchDailyReminder();
    return () => {
      stopUsageTimer();
      unwatchSpeech();
      unwatchReminder();
    };
  }, []);

  return (
    // A look paints the navigator too: where a screen leaves a gap (lessons, Sweet's rounded tab bar) its page shows, not the navigator's grey or black.
    <NavThemeProvider value={skin.look ? { ...navTheme, colors: { ...navTheme.colors, background: g.bg } } : navTheme}>
      <View
        testID="root-frame"
        // The gap below the screens is painted by the look, not by the white window.
        style={[{ flex: 1, paddingBottom: gutter }, skin.look && { backgroundColor: g.bg }]}
        onStartShouldSetResponderCapture={() => {
          if (touchCountsAsLearning(segments)) noteInteraction(sectionOf(segments)); // not on the board and settings screens
          noteSpeechTouch(); // the first touch lets the automatic read-aloud speak again
          return false; // never claim the touch, just observe it
        }}
      >
        <StatusBarStrip />
        <UsageToast hidden={(segments as string[])[0] === 'onboarding'} route={segments.join('/')} />
        <SpeechFeedback />
        {/* the one 💬 button of the stack screens (exam, placement, grammar, mistakes...): a screen only names its card (lib/screenFeedback.tsx). */}
        <Stack
          screenOptions={brutalHeaderOptions(g, skin)}
          screenLayout={({ children, route }) => (
            <ColumnFrame route={route.name}>
              <ScreenFeedbackFrame>{children}</ScreenFeedbackFrame>
            </ColumnFrame>
          )}
        >
          <Stack.Screen name="onboarding" options={{ headerShown: false }} />
          <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
          <Stack.Screen name="credits" options={{ headerShown: false }} />
          <Stack.Screen name="settings-learning" options={{ headerShown: false }} />
          <Stack.Screen name="missed-words" options={{ headerShown: false }} />
          <Stack.Screen name="biology" options={{ headerShown: false }} />
          <Stack.Screen name="settings-voice" options={{ headerShown: false }} />
          <Stack.Screen name="settings-data" options={{ headerShown: false }} />
          <Stack.Screen name="themes" options={{ headerShown: false }} />
          <Stack.Screen name="theme-mix" options={{ headerShown: false }} />
          <Stack.Screen name="grammar" options={{ headerShown: false }} />
          <Stack.Screen name="mistakes" options={{ headerShown: false }} />
          <Stack.Screen name="exam" options={{ headerShown: false }} />
          <Stack.Screen name="placement" options={{ headerShown: false }} />
          <Stack.Screen name="mock-exam" options={{ headerShown: false }} />
        </Stack>
        {returning && !arrived && <LoadingCat style={[StyleSheet.absoluteFill, { backgroundColor: Colors[theme].background }]} />}
        {talkAvailable() && <MariaTaps />}
        <HuAccentIntro />
        <LearnTip />
        {/* Web only: the testers use the web app. Waits while the route is unknown or a first-run screen (onboarding, placement) is on top. */}
        {Platform.OS === 'web' && (
          <ThanksPopup waiting={!segments.length || ['onboarding', 'placement'].includes((segments as string[])[0])} onClose={() => setThanksClosed(true)} />
        )}
        {/* The one-time "Four new looks" sheet: after the thank-you popup, and only once the app is where it resumes to. */}
        <LooksSheet returning={returning} waiting={!resumeSettled || (Platform.OS === 'web' && thanksDue())} />
        <StepsSheet returning={returning} waiting={!resumeSettled || isLooksSheetDue() || (Platform.OS === 'web' && thanksDue())} />
        {selfUpdateAvailable() && <SelfUpdateSheet waiting={!resumeSettled || (returning && isLooksSheetDue())} />}
      </View>
    </NavThemeProvider>
  );
}
