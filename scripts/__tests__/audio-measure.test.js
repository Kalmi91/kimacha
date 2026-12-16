const { measureWav, caseResult, resultCode } = require('../audio-measure.cjs');

function wav({ amplitude = 0, milliseconds = 1000, channels = 1, bits = 16, floating = false, junk = false } = {}) {
  const rate = 16000;
  const frames = rate * milliseconds / 1000;
  const width = bits / 8;
  const extra = junk ? 10 : 0;
  const b = Buffer.alloc(44 + extra + frames * channels * width);
  b.write('RIFF'); b.writeUInt32LE(b.length - 8, 4); b.write('WAVE', 8);
  b.write('fmt ', 12); b.writeUInt32LE(16, 16);
  b.writeUInt16LE(floating ? 3 : 1, 20); b.writeUInt16LE(channels, 22);
  b.writeUInt32LE(rate, 24); b.writeUInt32LE(rate * channels * width, 28);
  b.writeUInt16LE(channels * width, 32); b.writeUInt16LE(bits, 34);
  if (junk) { b.write('JUNK', 36); b.writeUInt32LE(1, 40); }
  b.write('data', 36 + extra); b.writeUInt32LE(frames * channels * width, 40 + extra);
  for (let i = 0; i < frames; i++) for (let ch = 0; ch < channels; ch++) {
    const value = ch === 0 ? amplitude * Math.sin(2 * Math.PI * 440 * i / rate) : 0;
    const at = 44 + extra + (i * channels + ch) * width;
    if (floating) b.writeFloatLE(value, at);
    else b.writeIntLE(Math.round(value * (2 ** (bits - 1) - 1)), at, width);
  }
  return b;
}

test('silence fails and a real-duration tone passes', () => {
  expect(measureWav(wav()).audible).toBe(false);
  const tone = measureWav(wav({ amplitude: 0.4 }));
  expect(tone.audible).toBe(true);
  expect(tone.peak).toBeCloseTo(0.4, 3);
  expect(tone.voicedMs).toBeGreaterThan(800);
});
test('quiet tone and short loud burst fail without weakening either threshold', () => {
  expect(measureWav(wav({ amplitude: 0.049 })).audible).toBe(false);
  expect(measureWav(wav({ amplitude: 0.8, milliseconds: 200 })).audible).toBe(false);
});
test('exactly 200 voiced milliseconds fails, 201 passes; stereo cannot double duration', () => {
  const constant = (milliseconds, channels = 1) => {
    const b = wav({ milliseconds, channels });
    for (let at = 44; at < b.length; at += 2) b.writeInt16LE(16384, at);
    return measureWav(b);
  };
  expect(constant(200).voicedMs).toBe(200);
  expect(constant(200).audible).toBe(false);
  expect(constant(201).audible).toBe(true);
  expect(constant(100, 2).audible).toBe(false);
});
test('stereo counts frames once, accepts padded chunks and float/24-bit PCM', () => {
  const mono = measureWav(wav({ amplitude: 0.5 }));
  expect(measureWav(wav({ amplitude: 0.5, channels: 2, junk: true })).voicedMs).toBe(mono.voicedMs);
  expect(measureWav(wav({ amplitude: 0.5, bits: 32, floating: true })).audible).toBe(true);
  expect(measureWav(wav({ amplitude: 0.5, bits: 24 })).audible).toBe(true);
});
test('broken or empty recordings are rig errors', () => {
  expect(() => measureWav(Buffer.from('invalid'))).toThrow();
  expect(() => measureWav(wav().subarray(0, 60))).toThrow('Truncated');
  expect(() => measureWav(wav({ milliseconds: 0 }))).toThrow('Empty');
});
test('silent failures and missing engines fail; only an exact missing-voice message is reported', () => {
  const noVoice = 'No voice for this language is installed. Install it in your device or browser settings.';
  const failed = 'Audio could not play. Try again or check your device or browser speech settings.';
  const noEngine = 'No speech engine or voices are available on this device. Enable text-to-speech in your device or browser settings.';
  expect(caseResult(false, [], [noVoice])).toBe('FAIL');
  expect(caseResult(false, [failed], [noVoice])).toBe('FAIL');
  expect(caseResult(false, [noEngine], [noVoice])).toBe('FAIL');
  expect(caseResult(false, [noVoice], [noVoice])).toBe('REPORTED');
  expect(caseResult(false, [noVoice, failed], [noVoice])).toBe('FAIL');
  expect(caseResult(true, [failed], [noVoice])).toBe('AUDIBLE');
  expect(caseResult(true, [], [noVoice], 'recorded')).toBe('AUDIBLE');
  expect(caseResult(true, [], [noVoice], 'none')).toBe('FAIL');
});
test('reported and skipped cases are partial; any measured failure wins', () => {
  const reported = { pair: 'hu-es', case: 'learn', result: 'REPORTED' };
  expect(resultCode([reported, { ...reported, pair: 'en-es' }])).toBe(3);
  expect(resultCode([reported, { pair: 'en-es', case: 'learn', result: 'AUDIBLE' }])).toBe(3);
  expect(resultCode([{ result: 'AUDIBLE' }, { result: 'AUDIBLE' }])).toBe(0);
  expect(resultCode([{ result: 'FAIL' }])).toBe(1);
  expect(resultCode([{ result: 'SKIPPED' }])).toBe(3);
  expect(resultCode([{ result: 'SKIPPED' }, { result: 'FAIL' }])).toBe(1);
  expect(resultCode([reported, { result: 'FAIL' }])).toBe(1);
});
