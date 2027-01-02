import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { ActivityIndicator, Modal, StyleSheet, View } from 'react-native';
import { useFonts } from 'expo-font';
import { Text } from '@/components/KText';

import CloudLogin from '@/components/cloud/CloudLogin';
import CloudWelcome from '@/components/cloud/CloudWelcome';
import HowtoIntro from '@/components/cloud/HowtoIntro';
import LoadingCat from '@/components/LoadingCat';
import TroubleCat from '@/components/TroubleCat';
import { ActionButton, TitleText } from '@/components/grammar/Themed';
import Colors from '@/constants/Colors';
import { FONT_FILES } from '@/constants/Fonts';
import { fontSize, fontWeight, lineHeight, radius, spacing, tapTarget } from '@/constants/Theme';
import { getProgress, putProgress, type LoginData } from '@/lib/cloud/api';
import { hasVisited, markVisited, setCloudGuest, subscribeGateRequests, type GateRequest } from '@/lib/cloud/guest';
import { initFunnel, noteFunnel } from '@/lib/cloud/funnel';
import { clearGuestSave, loadGuestSave, startGuestSave } from '@/lib/cloud/guestSave';
import { browserLanguage } from '@/lib/cloud/howto';
import { mergeCloudPayloads } from '@/lib/cloud/merge';
import { clearSession, loadSession, saveSession } from '@/lib/cloud/session';
import { reloadIfStale } from '@/lib/cloud/staleBundle';
import { exportCloudPayload, restoreFromCloud, snapshotKey, startSync } from '@/lib/cloud/sync';
import { prefetchContentPacks } from '@/lib/games/content/webPacks';
import { useGrammarColors } from '@/lib/grammarColors';
import { chooseGateLanguage, currentLanguage, gateLanguage, setLanguage, t } from '@/lib/i18n';
import { captureLearnLink } from '@/lib/learnLink';
import { ThemeProvider, useTheme } from '@/lib/ThemeContext';

// The web gate above the whole app (app/_layout.tsx, web only): with a session there is no app tree until the saved
// progress is in the local DB, so the app's own DB start-up already sees it. Then the sync runs for as long as the page lives.
// Without a session the visitor is a guest (lib/cloud/guest.ts): a first visit goes straight to the onboarding, a later one meets
// the welcome screen first (Sign in / Create account / Skip), unless this browser holds a guest's progress (lib/cloud/guestSave.ts):
// then the app opens where the guest left it. A guest has no sync; a modal over the app shows
// what a screen asks for: the how-to video and the sign-in from the first question, the create-account form from the done screen.
type Phase = 'boot' | 'contentError' | 'welcome' | 'guest' | 'loading' | 'error' | 'ready';
// A request that never answers must not leave the visitor with a spinner: after this long the cat offers a page reload. The load
// goes on behind it, so a slow connection still arrives.
export const SLOW_LOAD_MS = 20_000;

// The web DB lives in memory and still holds the old account's progress, so the way back to a clean sign-in is a page restart.
function restartAtLogin() {
  clearSession();
  window.location.reload();
}

// `trouble`: the text is about an outage, the cat says it.
function Notice({ title, text, spinner = false, trouble = false, children }: { title?: string; text: string; spinner?: boolean; trouble?: boolean; children?: ReactNode }) {
  const { theme } = useTheme();
  const colors = Colors[theme];
  const g = useGrammarColors();
  return (
    <View testID="cloud-notice" style={[styles.notice, { backgroundColor: colors.background }]}>
      {title ? <TitleText variant="title" style={[styles.noticeTitle, { color: g.ink }]}>{title}</TitleText> : null}
      {trouble ? <View style={styles.trouble}><TroubleCat testID="cloud-trouble" detail={text} /></View> : <Text style={[styles.noticeText, { color: g.ink }]}>{text}</Text>}
      {/* beside the cat that repairs no second cat plays */}
      {spinner ? (trouble ? <ActivityIndicator color={colors.tint} /> : <LoadingCat />) : null}
      {children}
    </View>
  );
}

function LoadingNotice({ slow }: { slow: boolean }) {
  const s = t().cloud;
  if (!slow) return <Notice text={s.loading} spinner />;
  return (
    <Notice text={s.loadSlow} spinner trouble>
      <NoticeButton testID="cloud-retry" label={s.retry} onPress={() => window.location.reload()} />
    </Notice>
  );
}

function NoticeButton({ testID, label, onPress }: { testID: string; label: string; onPress: () => void }) {
  const { theme } = useTheme();
  const colors = Colors[theme];
  return (
    <ActionButton
      testID={testID}
      label={label}
      onPress={onPress}
      brutalStyle={styles.button}
      classicStyle={[styles.button, styles.classicButton, { backgroundColor: colors.tint }]}
      classicTextStyle={[styles.classicButtonText, { color: colors.onTint }]}
    />
  );
}

// The guest's modal over the app, opened by a screen's request (lib/cloud/guest.ts requestGate). It has its own ThemeProvider:
// the gate sits above the app's one.
function GuestOverlay({ onLoggedIn }: { onLoggedIn: (data: LoginData) => void }) {
  const [step, setStep] = useState<GateRequest | null>(null);
  const [, setLang] = useState('');
  useEffect(() => subscribeGateRequests(setStep), []);
  const close = () => setStep(null);
  const chooseLanguage = (code: string) => {
    chooseGateLanguage(code);
    setLang(code);
  };

  return (
    <Modal visible={step !== null} animationType="fade" onRequestClose={close}>
      <ThemeProvider newVisitor>
        {step === 'howto' ? <HowtoIntro key={currentLanguage()} onLanguage={chooseLanguage} onDone={close} onSignIn={() => setStep('choose')} /> : null}
        {step === 'create' ? <CloudLogin mode="create" onLoggedIn={onLoggedIn} onBack={close} /> : null}
        {step === 'choose' ? <CloudWelcome onLoggedIn={onLoggedIn} thirdLabel={t().cloud.welcomeCancel} onThird={close} /> : null}
      </ThemeProvider>
    </Modal>
  );
}

export default function CloudGate({ children }: { children: ReactNode }) {
  const [fontsLoaded, fontsError] = useFonts({ ...FONT_FILES });
  const [initial] = useState(loadSession);
  // the phase is decided after mount: the static web export renders without localStorage, and the first client render must match it
  const [phase, setPhase] = useState<Phase>('boot');
  // the first render is English (see above); a change here renders the loading text again in the visitor's language
  const [gateLang, setGateLang] = useState('en');
  // One clock for the whole wait: the lessons and then the saved progress load behind the same spinner, so a slow first part must
  // not start the second part's 20 s again (up to 40 s without a way on).
  const waiting = phase === 'boot' || phase === 'loading';
  const [slow, setSlow] = useState(false);
  useEffect(() => {
    if (!waiting) return;
    const timer = setTimeout(() => setSlow(true), SLOW_LOAD_MS);
    return () => {
      clearTimeout(timer);
      setSlow(false);
    };
  }, [waiting]);
  const token = useRef<string | null>(initial?.token ?? null);
  const stopSync = useRef<(() => void) | null>(null);
  const started = useRef(false);

  // The progress is in hand: restore it, take the baseline, start the sync, let the app mount.
  const enter = useCallback(async (tok: string, payload: string | null, rev: number) => {
    try {
      await restoreFromCloud(payload);
    } catch {
      setPhase('error');
      return;
    }
    stopSync.current = startSync(tok, await snapshotKey(), restartAtLogin, rev);
    setPhase('ready');
  }, []);

  const restore = useCallback(
    async (tok: string) => {
      setPhase('loading');
      const res = await getProgress(tok);
      if (res.ok) {
        await enter(tok, res.data.payload, res.data.rev);
      } else if (res.error === 'bad_token') {
        clearSession();
        token.current = null;
        setPhase('welcome');
      } else {
        // never mount the app on an empty DB here: its first upload would overwrite the saved progress
        setPhase('error');
      }
    },
    [enter],
  );

  // The lesson packs come first (lib/games/content/webPacks.ts: the web bundle holds no lesson JSON), then the decision.
  // Meanwhile the bundle check (lib/cloud/staleBundle.ts) runs: a bundle older than the deployed one reloads instead of going on.
  const start = useCallback(async () => {
    // for the lesson error, the loading text and the welcome screen; a restored session's own language replaces it later
    const lang = gateLanguage(browserLanguage());
    setLanguage(lang);
    setGateLang(lang);
    const stale = reloadIfStale();
    try {
      await prefetchContentPacks();
    } catch {
      if (await stale) return;
      setPhase('contentError');
      return;
    }
    if (await stale) return;
    const returning = hasVisited();
    // from now on this browser is a returning one, with or without a session (a dead token then lands on the welcome screen)
    markVisited();
    initFunnel();
    captureLearnLink();
    if (token.current) {
      void restore(token.current);
      return;
    }
    const saved = loadGuestSave();
    if (saved !== null) {
      try {
        await restoreFromCloud(saved);
        setPhase('guest');
        return;
      } catch {
        clearGuestSave(); // not readable: a fresh start instead of the same error on every visit
      }
    }
    setPhase(returning ? 'welcome' : 'guest');
  }, [restore]);

  useEffect(() => {
    if (started.current) return;
    started.current = true;
    void start();
  }, [start]);

  useEffect(() => () => stopSync.current?.(), []);

  // the Settings sign-in row shows only while the guest phase lasts
  useEffect(() => {
    setCloudGuest(phase === 'guest');
    return () => setCloudGuest(false);
  }, [phase]);

  // a guest's progress is kept on this browser until an account takes it over
  const stopGuestSave = useRef<(() => void) | null>(null);
  useEffect(() => {
    if (phase !== 'guest') return;
    stopGuestSave.current = startGuestSave();
    return () => stopGuestSave.current?.();
  }, [phase]);
  const endGuestSave = () => {
    stopGuestSave.current?.();
    clearGuestSave();
  };

  // the first time app content is visible, once per browser
  useEffect(() => {
    if (phase === 'guest' || phase === 'ready') noteFunnel('start');
  }, [phase]);

  const onLoggedIn = (data: LoginData) => {
    if (data.created) noteFunnel('account');
    saveSession({ name: data.displayName, token: data.token });
    token.current = data.token;
    setPhase('loading');
    void enter(data.token, data.payload, data.rev);
  };

  // A guest signs in from the modal. A new or empty account just takes over the guest's progress: the sync's first round
  // uploads it, no reload. An account that has progress becomes the base of the merge (mergeCloudPayloads keeps the fields of its
  // FIRST argument that have no rule), the guest's cards melt into it, and the restart loads the result through the restore path.
  // If the upload fails the guest's cards are lost and the account stays as it was.
  const onGuestLoggedIn = async (data: LoginData) => {
    if (data.created) noteFunnel('account');
    if (data.payload === null) {
      saveSession({ name: data.displayName, token: data.token });
      token.current = data.token;
      stopSync.current = startSync(data.token, null, restartAtLogin, data.rev);
      endGuestSave();
      setPhase('ready');
      return;
    }
    try {
      await putProgress(data.token, mergeCloudPayloads(data.payload, await exportCloudPayload()), false, data.rev);
    } catch {
      // the export failed: the restart below still loads the account as it is
    }
    saveSession({ name: data.displayName, token: data.token });
    endGuestSave();
    window.location.reload();
  };

  const retry = () => {
    if (phase === 'contentError') {
      setPhase('boot');
      void start();
    } else if (token.current) void restore(token.current);
  };

  if (phase === 'ready' || phase === 'guest') {
    return (
      <>
        {children}
        {phase === 'guest' ? <GuestOverlay onLoggedIn={(data) => void onGuestLoggedIn(data)} /> : null}
      </>
    );
  }
  if (!fontsLoaded && !fontsError) return null;

  const chooseLanguage = (code: string) => {
    chooseGateLanguage(code);
    setGateLang(code);
  };

  const s = t().cloud;
  return (
    <ThemeProvider newVisitor={phase === 'welcome'} lastLook>
      {waiting ? <LoadingNotice key={gateLang} slow={slow} /> : null}
      {phase === 'contentError' ? (
        <Notice text={s.contentLoadFailed} trouble>
          <NoticeButton testID="cloud-retry" label={s.retry} onPress={retry} />
        </Notice>
      ) : null}
      {phase === 'welcome' ? <CloudWelcome key={gateLang} onLanguage={chooseLanguage} onLoggedIn={onLoggedIn} thirdLabel={s.welcomeSkip} onThird={() => setPhase('guest')} /> : null}
      {phase === 'error' ? (
        <Notice text={s.loadFailed} trouble>
          <NoticeButton testID="cloud-retry" label={s.retry} onPress={retry} />
          <NoticeButton testID="cloud-back" label={s.backToLogin} onPress={restartAtLogin} />
        </Notice>
      ) : null}
    </ThemeProvider>
  );
}

const styles = StyleSheet.create({
  notice: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: spacing.xl, gap: spacing.md },
  noticeTitle: { fontSize: fontSize.xl, lineHeight: lineHeight.xl, textAlign: 'center' },
  noticeText: { fontSize: fontSize.md, lineHeight: lineHeight.md, textAlign: 'center' },
  trouble: { width: '100%', maxWidth: 360 },
  // full width on a phone, a centred 360 on a wide screen (a stretched button with a cap starts at the left edge)
  button: { alignSelf: 'center', width: '100%', maxWidth: 360 },
  classicButton: { minHeight: tapTarget, borderRadius: radius.lg, alignItems: 'center', justifyContent: 'center', paddingHorizontal: spacing.xl },
  classicButtonText: { fontSize: fontSize.lg, fontWeight: fontWeight.bold },
});
