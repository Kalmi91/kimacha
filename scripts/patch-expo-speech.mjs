// FB529 ("it does not say it, as if it went buggy"): expo-speech 56.0.3 shuts its Android
// TextToSpeech down when the Activity is destroyed (Back on the home screen, or Android reclaiming
// the Activity), but the module and its `by lazy` instance live on with the process. After the app
// is reopened every speak() fails with "speak failed: not bound to TTS engine" (logcat on the
// kimacha_smoke emulator, 2026-10-31), so the app stays silent until the process dies.
// The engine is bound to the React context, not to the Activity, so it is shut down with the
// module instead. Runs as postinstall (npm ci in CI and in the release worktree); SDK 56 links
// expo-speech as a prebuilt AAR, so package.json `expo.autolinking.android.buildFromSource` makes
// Gradle compile it from this patched source. lib/__tests__/expoSpeechPatch.test.ts fails
// when the file is not patched (e.g. an expo-speech update changed it: check whether the bug is
// fixed upstream and drop this script).
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const file = fileURLToPath(
  new URL('../node_modules/expo-speech/android/src/main/java/expo/modules/speech/SpeechModule.kt', import.meta.url),
);
const before = `    OnActivityDestroys {
      textToSpeech.shutdown()
    }`;
const after = `    OnDestroy {
      _textToSpeech?.shutdown()
    }`;

if (!existsSync(file)) {
  console.warn(`patch-expo-speech: ${file} not found, skipped`);
} else {
  const source = readFileSync(file, 'utf8').replace(/\r\n/g, '\n');
  if (source.includes(after)) {
    console.log('patch-expo-speech: already patched');
  } else if (source.includes(before)) {
    writeFileSync(file, source.replace(before, after));
    console.log('patch-expo-speech: TextToSpeech now shuts down with the module, not the Activity');
  } else {
    console.warn('patch-expo-speech: expected block not found, expo-speech changed (see lib/__tests__/expoSpeechPatch.test.ts)');
  }
}

// FB675: stop() must also drop speech waiting for TextToSpeech initialization; otherwise onInit speaks it
// after the learner has already stopped it or started a word-pack recording. Share onInit's lock.
// The engine's own stop() runs outside that lock: Android calls onInit on the main thread while it holds
// TextToSpeech's start lock, and stop() needs the same start lock, so holding the module lock across it
// froze the app (ANR on the 4.2.16 release smoke: stop() at launch while the engine was still starting).
// Before the engine exists there is nothing to stop, so stop() does not create it.
const stopBefore = `    AsyncFunction<Unit>("stop") {
      textToSpeech.stop()
    }`;
const stopLocked = `    AsyncFunction<Unit>("stop") {
      synchronized(this@SpeechModule) {
        delayedUtterances.clear()
        textToSpeech.stop()
      }
    }`;
const stopAfter = `    AsyncFunction<Unit>("stop") {
      val tts = synchronized(this@SpeechModule) {
        delayedUtterances.clear()
        _textToSpeech
      }
      tts?.stop()
    }`;

if (existsSync(file)) {
  const source = readFileSync(file, 'utf8').replace(/\r\n/g, '\n');
  if (source.includes(stopAfter)) {
    console.log('patch-expo-speech: pending speech stop already patched');
  } else if (source.includes(stopBefore) || source.includes(stopLocked)) {
    writeFileSync(file, source.replace(source.includes(stopBefore) ? stopBefore : stopLocked, stopAfter));
    console.log('patch-expo-speech: stop now clears pending speech without holding the lock over the engine');
  } else {
    throw new Error('patch-expo-speech: stop block changed; pending speech cancellation was not patched');
  }
}

// 2026-12-20, 4.2.36 crashed at start: getVoices() threw inside onInit ("Unable to get voices"). No
// promise wraps that call, so the throw killed the app; reject the waiting promise instead (lib/speech.ts
// loadVoices() already catches it).
const voicesBefore = `          for (promise in delayedGetVoices) {
            promise.resolve(getVoices())
          }`;
const voicesAfter = `          for (promise in delayedGetVoices) {
            try {
              promise.resolve(getVoices())
            } catch (err: CodedException) {
              promise.reject(err)
            }
          }`;
const promiseImport = 'import expo.modules.kotlin.Promise\n';
const exceptionImport = 'import expo.modules.kotlin.exception.CodedException\n';

if (existsSync(file)) {
  const source = readFileSync(file, 'utf8').replace(/\r\n/g, '\n');
  if (source.includes(voicesAfter) && source.includes(exceptionImport)) {
    console.log('patch-expo-speech: pending voice list already patched');
  } else if (source.includes(voicesBefore) && source.includes(promiseImport)) {
    const patched = source.replace(voicesBefore, voicesAfter);
    writeFileSync(file, patched.replace(promiseImport, promiseImport + exceptionImport));
    console.log('patch-expo-speech: a missing voice list now rejects the promise instead of crashing');
  } else {
    throw new Error('patch-expo-speech: getVoices block in onInit changed; the start-up crash was not patched');
  }
}
