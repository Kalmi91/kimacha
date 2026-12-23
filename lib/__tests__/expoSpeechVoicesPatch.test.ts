// Run the installer against an isolated copy, without changing the installed native dependency.
import { spawnSync } from 'child_process';
import { copyFileSync, mkdirSync, mkdtempSync, readFileSync, rmSync } from 'fs';
import { dirname, join, resolve, sep } from 'path';

it('rejects the pending voice list requests instead of crashing when TTS gives no voices, with an idempotent patch', () => {
  const fixture = mkdtempSync(join(__dirname, 'speech-voices-'));
  const script = join(fixture, 'scripts/patch-expo-speech.mjs');
  const modulePath = 'node_modules/expo-speech/android/src/main/java/expo/modules/speech/SpeechModule.kt';
  const native = join(fixture, modulePath);
  try {
    mkdirSync(dirname(script), { recursive: true });
    mkdirSync(dirname(native), { recursive: true });
    copyFileSync(join(__dirname, '../../scripts/patch-expo-speech.mjs'), script);
    copyFileSync(join(__dirname, '../..', modulePath), native);
    const run = () => {
      const result = spawnSync(process.execPath, [script], { encoding: 'utf8', timeout: 10000, windowsHide: true });
      expect(result.error).toBeUndefined();
      expect(result.status).toBe(0);
      return readFileSync(native, 'utf8');
    };
    const patched = run();
    // onInit runs on the main thread with no promise around it, so a throw there kills the app.
    expect(patched).toMatch(/for \(promise in delayedGetVoices\)\s*\{\s*try\s*\{\s*promise\.resolve\(getVoices\(\)\)\s*\}\s*catch \(err: CodedException\)\s*\{\s*promise\.reject\(err\)\s*\}/);
    expect(patched).toContain('import expo.modules.kotlin.exception.CodedException');
    expect(run()).toBe(patched);
  } finally {
    if (!resolve(fixture).startsWith(`${resolve(__dirname)}${sep}`)) throw new Error('Unexpected fixture path');
    rmSync(fixture, { recursive: true, force: true });
  }
});
