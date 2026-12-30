import { useEffect, useRef, useState } from 'react';
import { AppState, Modal, Pressable, StyleSheet, View } from 'react-native';
import { useSegments } from 'expo-router';

import { Text } from '@/components/KText';
import TroubleCat from '@/components/TroubleCat';
import { ActionButton, ProgressBar, themedSheetStyle } from '@/components/grammar/Themed';
import Colors from '@/constants/Colors';
import { fontSize, fontWeight, lineHeight, radius, spacing, tapTarget } from '@/constants/Theme';
import { useGrammarColors } from '@/lib/grammarColors';
import { t } from '@/lib/i18n';
import { somethingOpen } from '@/lib/noRestart';
import { apkBytes, appBack, appLeft, checkForUpdate, installApk, restartToUpdate, setRestartColors, useSelfUpdate, type UpdateState } from '@/lib/selfUpdate';
import { useTheme } from '@/lib/ThemeContext';
import { useModalInsets } from '@/lib/useModalInsets';
import { useWideDialog } from '@/lib/useWideLayout';

const megabytes = (bytes: number) => Math.round(bytes / 1e6);

/** What the sheet says in a step, and what its main button does (none while it works). Null = nothing to show. */
function contentOf(state: UpdateState): { title: string; text: string; button?: string; onPress?: () => void; trouble?: boolean; percent?: number } | null {
  const s = t().selfUpdate;
  switch (state.step) {
    case 'restart':
      if (!state.asked) return null; // it came by itself and starts by itself
      return { title: s.readyTitle, text: s.readyText, button: s.restart, onPress: () => void restartToUpdate() };
    case 'apk':
      return { title: s.apkTitle(state.apk.version), text: s.apkText(megabytes(apkBytes(state.apk))), button: s.install, onPress: () => void installApk() };
    case 'permission':
      return { title: s.permissionTitle, text: s.permissionText, button: s.openSettings, onPress: () => void installApk() };
    case 'downloading': {
      const all = apkBytes(state.apk);
      return { title: s.downloading, text: `${megabytes(state.done)} / ${megabytes(all)} MB`, percent: Math.round((state.done / all) * 100) };
    }
    case 'installing':
      return { title: s.installing, text: s.installingText };
    case 'no-space':
      return { title: s.apkTitle(state.apk.version), text: s.noSpace(megabytes(apkBytes(state.apk) * 3)), button: t().trouble.retry, onPress: () => void installApk() };
    case 'failed':
      return { title: s.apkTitle(state.apk.version), text: s.failed, trouble: true, button: t().trouble.retry, onPress: () => void installApk() };
    default:
      return null;
  }
}

// eslint-disable-next-line @typescript-eslint/no-require-imports -- the player is not loaded at the start for this
const listeningPlays = (): boolean => (require('@/lib/listening/player') as typeof import('@/lib/listening/player')).listeningState().playing;

// The update of the sideload app (lib/selfUpdate.ts): it looks for one when the app comes to the front. The sheet comes up for a new
// APK, and for a small update only when the learner looked for it; only over a tab screen, never over a lesson or an exam. "Later" puts it away until the next start; the row in Settings goes on from there.
export default function SelfUpdateSheet({ waiting }: { waiting: boolean }) {
  const state = useSelfUpdate();
  const segments = useSegments() as string[];
  const { theme } = useTheme();
  const colors = Colors[theme];
  const g = useGrammarColors();
  const dialog = useWideDialog();
  const modalInsets = useModalInsets();
  const [later, setLater] = useState<UpdateState['step'] | null>(null);

  const onTabs = segments[0] === '(tabs)';
  const onTabsRef = useRef(onTabs);
  useEffect(() => {
    onTabsRef.current = onTabs;
  }, [onTabs]);

  useEffect(() => setRestartColors(g.bg, g.a), [g.bg, g.a]);

  useEffect(() => {
    void checkForUpdate();
    const sub = AppState.addEventListener('change', (next) => {
      if (next === 'background') appLeft();
      else if (next === 'active') appBack(() => !onTabsRef.current || somethingOpen() || listeningPlays());
    });
    return () => sub.remove();
  }, []);

  const content = contentOf(state);
  const busy = state.step === 'downloading' || state.step === 'installing';
  if (!content || waiting || !onTabs || later === state.step) return null;
  const close = () => {
    if (!busy) setLater(state.step);
  };
  return (
    <Modal transparent animationType="slide" onRequestClose={close}>
      <View style={[styles.overlay, dialog.overlay]}>
        <View testID="self-update" style={[styles.sheet, { backgroundColor: colors.card }, themedSheetStyle(g), modalInsets.sheet(spacing.xl), dialog.box]}>
          <Text variant="title" style={[styles.title, { color: colors.text }]}>{content.title}</Text>
          {content.trouble ? (
            <TroubleCat testID="self-update-trouble" detail={content.text} small />
          ) : (
            <Text testID="self-update-text" style={[styles.text, { color: colors.text }]}>{content.text}</Text>
          )}
          {content.percent !== undefined && <ProgressBar pct={content.percent} testID="self-update-progress" trackColor={colors.border} fillColor={colors.tint} />}
          {content.button && content.onPress && (
            <>
              <ActionButton testID="self-update-go" label={content.button} fill="a" onPress={content.onPress} classicStyle={[styles.button, { backgroundColor: colors.tint }]} classicTextStyle={[styles.buttonText, { color: colors.onTint }]} />
              <Pressable testID="self-update-later" accessibilityRole="button" onPress={close} style={styles.button}>
                <Text style={[styles.buttonText, { color: colors.text }]}>{t().selfUpdate.later}</Text>
              </Pressable>
            </>
          )}
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.5)', justifyContent: 'flex-end' },
  sheet: { borderTopLeftRadius: 20, borderTopRightRadius: 20, padding: spacing.lg, paddingBottom: spacing.xl, gap: spacing.sm },
  title: { fontSize: fontSize.lg, lineHeight: lineHeight.lg, fontWeight: fontWeight.bold, textAlign: 'center' },
  text: { fontSize: fontSize.md, lineHeight: lineHeight.md, textAlign: 'center' },
  button: { minHeight: tapTarget, borderRadius: radius.lg, alignItems: 'center', justifyContent: 'center', paddingHorizontal: spacing.md },
  buttonText: { fontSize: fontSize.md, fontWeight: fontWeight.bold },
});
