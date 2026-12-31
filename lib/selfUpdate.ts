// The sideload app keeps itself up to date (cloud/updates.ts serves it, scripts/app-update.mjs publishes). Two ways:
//   - a JS update (lessons, looks, fixes) downloads by itself, without a word, and runs from the next start on
//   - a new APK (native change) is offered; one tap downloads and installs it
// With the "Automatic updates" switch of the settings off, nothing is looked for until the learner asks in the settings.
// Only a build with the update key does this: never the web, never the Play build (plugins/withSelfUpdate.js).
import { useSyncExternalStore } from 'react';
import { Platform } from 'react-native';

import { appBuildTag } from '@/lib/appBuild';
import { clearFlag, isFlagSet, setFlag } from '@/lib/onceFlag';
import { appInstaller } from '@/modules/app-installer';

const BASE_URL = 'https://app.kimacha.com/updates';
const CHECK_EVERY_MS = 60 * 60 * 1000;
// Android can keep the app in memory for days. Back after this long is a new start too.
const NEW_START_AFTER_MS = 30 * 60 * 1000;
// Cloudflare lets 20 requests through in 10 seconds, then blocks the address for 10. An update with many new pictures stops there,
// but the files it has got stay on the phone: each further try brings the next ones.
const FETCH_TRIES = 15;
const FETCH_AGAIN_AFTER_MS = 12 * 1000;
const MANUAL_KEY = 'kimacha.manualUpdates';

// Metro inlines both; see lib/buildFlavor.ts.
const updateKey = (): string | null => (process.env.EXPO_PUBLIC_PLAY_STORE === '1' ? null : process.env.EXPO_PUBLIC_KIMACHA_UPDATE_KEY || null);

export const selfUpdateAvailable = (): boolean => Platform.OS === 'android' && !__DEV__ && updateKey() !== null;

/** /updates/native: the newest APK, in pieces, so a broken download goes on where it stopped. */
export type NativeUpdate = { versionCode: number; version: string; parts: { bytes: number; sha256: string }[] };

export type UpdateState =
  | { step: 'idle' | 'checking' | 'latest' | 'offline' }
  /** Downloaded. `asked`: the learner looked for it, so the app says that it is there. */
  | { step: 'restart'; asked: boolean }
  | { step: 'apk' | 'permission' | 'installing' | 'no-space' | 'failed'; apk: NativeUpdate }
  | { step: 'downloading'; apk: NativeUpdate; done: number };

/* eslint-disable @typescript-eslint/no-require-imports -- loaded only in a build that updates itself */
const updates = () => require('expo-updates') as typeof import('expo-updates');
const files = () => require('@dr.pogodin/react-native-fs') as typeof import('@dr.pogodin/react-native-fs');
/* eslint-enable @typescript-eslint/no-require-imports */

let state: UpdateState = { step: 'idle' };
let checkedAt = 0;
let leftAt: number | null = null;
const listeners = new Set<() => void>();

function set(next: UpdateState): void {
  state = next;
  listeners.forEach((l) => l());
}

export function useSelfUpdate(): UpdateState {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => void listeners.delete(l);
    },
    () => state,
  );
}

export const apkBytes = (apk: NativeUpdate): number => apk.parts.reduce((sum, part) => sum + part.bytes, 0);

/** The running version. After a JS update also when that was published, because the version may be the same as in the APK. */
export function versionLabel(): string {
  if (!selfUpdateAvailable()) return appBuildTag();
  const { isEmbeddedLaunch, createdAt } = updates();
  return isEmbeddedLaunch || !createdAt ? appBuildTag() : `${appBuildTag()} · ${createdAt.toLocaleString()}`;
}

const headers = (): Record<string, string> => ({ 'Kimacha-Update-Key': updateKey() ?? '' });
const apkRoot = (): string => `${files().CachesDirectoryPath}/kimacha-apk`;

async function newerApk(): Promise<NativeUpdate | null> {
  const res = await fetch(`${BASE_URL}/native`, { headers: headers() });
  if (res.status === 404) return null; // none published yet
  if (!res.ok) throw new Error(`update: HTTP ${res.status}`);
  const apk = (await res.json()) as NativeUpdate;
  return apk.versionCode > Number(updates().runtimeVersion) ? apk : null;
}

export const autoUpdateOn = (): boolean => !isFlagSet(MANUAL_KEY);

export function setAutoUpdate(on: boolean): void {
  if (!on) return setFlag(MANUAL_KEY);
  clearFlag(MANUAL_KEY);
  void checkForUpdate();
}

async function fetchUpdate(byHand: boolean): Promise<void> {
  for (let tries = 1; ; tries++) {
    try {
      await updates().fetchUpdateAsync();
      return;
    } catch (e) {
      // switched off meanwhile: the automatic one stops
      if (tries === FETCH_TRIES || (!byHand && !autoUpdateOn())) throw e;
      await new Promise((resolve) => setTimeout(resolve, FETCH_AGAIN_AFTER_MS));
    }
  }
}

/** Looks for an update; a JS update is downloaded right away. The automatic check (`byHand` false) runs at most once an hour,
 *  and not at all when the learner switched it off. */
export async function checkForUpdate(byHand = false): Promise<void> {
  if (!selfUpdateAvailable()) return;
  // something is found or running already
  if (!['idle', 'latest', 'offline'].includes(state.step)) return;
  if (!byHand && (!autoUpdateOn() || Date.now() - checkedAt < CHECK_EVERY_MS)) return;
  checkedAt = Date.now();
  set({ step: 'checking' });
  try {
    const apk = await newerApk();
    if (apk) return set({ step: 'apk', apk });
    const fs = files();
    if (await fs.exists(apkRoot())) await fs.unlink(apkRoot()); // the pieces of the APK that runs now
    const { isAvailable, isRollBackToEmbedded } = await updates().checkForUpdateAsync();
    if (!isAvailable && !isRollBackToEmbedded) return set({ step: 'latest' });
    await fetchUpdate(byHand);
    set({ step: 'restart', asked: byHand });
  } catch (e) {
    console.warn('selfUpdate: check', e);
    checkedAt = 0; // the next time the app comes to the front it tries again
    set({ step: 'offline' });
  }
}

// What the phone shows while the app restarts; without it expo-updates shows a white screen, in a dark look too.
let restartScreen: { backgroundColor: string; spinner: { color: string } } | undefined;
export function setRestartColors(background: string, spinner: string): void {
  // the native side takes only this form of a colour
  const hex = /^#[\da-f]{6}$/i;
  restartScreen = hex.test(background) && hex.test(spinner) ? { backgroundColor: background, spinner: { color: spinner } } : undefined;
}

export const restartToUpdate = (): Promise<void> => updates().reloadAsync({ reloadScreenOptions: restartScreen });

export function appLeft(): void {
  leftAt = Date.now();
}

/** The app is in front again. After a long time away a downloaded update starts now, unless that would interrupt something (`busy`). */
export function appBack(busy: () => boolean): void {
  const longAway = leftAt !== null && Date.now() - leftAt >= NEW_START_AFTER_MS;
  leftAt = null;
  if (longAway && state.step === 'restart' && autoUpdateOn() && !busy()) {
    restartToUpdate().catch((e) => console.warn('selfUpdate: restart', e)); // then it runs from the next cold start
    return;
  }
  resumeInstall();
  void checkForUpdate();
}

async function fetchPieces(apk: NativeUpdate): Promise<string[]> {
  const fs = files();
  const dir = `${apkRoot()}/${apk.versionCode}`;
  await fs.mkdir(dir);
  const paths: string[] = [];
  let before = 0;
  for (const [i, part] of apk.parts.entries()) {
    const path = `${dir}/${i}`;
    paths.push(path);
    // a piece gets its name only when it is whole
    if (!(await fs.exists(path))) {
      const start = before;
      const { promise } = fs.downloadFile({
        fromUrl: `${BASE_URL}/apk/${apk.versionCode}/${i}`,
        toFile: `${path}.tmp`,
        headers: headers(),
        progressInterval: 500,
        connectionTimeout: 15000,
        readTimeout: 20000,
        progress: ({ bytesWritten }) => set({ step: 'downloading', apk, done: start + Math.min(bytesWritten, part.bytes) }),
      });
      const { statusCode } = await promise;
      if (statusCode !== 200) throw new Error(`piece ${i}: HTTP ${statusCode}`);
      if ((await fs.hash(`${path}.tmp`, 'sha256')).toLowerCase() !== part.sha256) throw new Error(`piece ${i}: another content`);
      await fs.moveFile(`${path}.tmp`, path);
    }
    before += part.bytes;
    set({ step: 'downloading', apk, done: before });
  }
  return paths;
}

/** Downloads the offered APK and installs it. It stops at `permission` until the learner allowed it in the phone's settings. */
export async function installApk(): Promise<void> {
  if (!('apk' in state) || state.step === 'downloading' || state.step === 'installing') return;
  const { apk } = state;
  const installer = appInstaller();
  if (!installer) return;
  if (!installer.canInstall()) {
    if (state.step === 'permission') installer.openInstallSettings();
    return set({ step: 'permission', apk });
  }
  set({ step: 'downloading', apk, done: 0 });
  try {
    // the pieces, Android's copy of them, and the installed app next to the old one
    const { freeSpace } = await files().getFSInfo();
    if (freeSpace < apkBytes(apk) * 3) return set({ step: 'no-space', apk });
    const paths = await fetchPieces(apk);
    set({ step: 'installing', apk });
    await installer.install(paths); // Android closes the app here
  } catch (e) {
    // "Cancel" on Android's own question is not a failure
    if ((e as { code?: string }).code === 'ERR_INSTALL_ABORTED') return set({ step: 'apk', apk });
    console.warn('selfUpdate: apk', e);
    set({ step: 'failed', apk });
  }
}

/** Back from the phone's settings with the permission: go on. */
export function resumeInstall(): void {
  if (state.step === 'permission' && appInstaller()?.canInstall()) void installApk();
}
