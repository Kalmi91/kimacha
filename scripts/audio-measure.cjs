// Pure WAV measurement: count frames, not channels, above the fixed full-scale threshold.
const LEVEL = 0.05;
const MIN_VOICED_MS = 200;

function measureWav(bytes) {
  const b = Buffer.from(bytes);
  if (b.toString('ascii', 0, 4) !== 'RIFF' || b.toString('ascii', 8, 12) !== 'WAVE') throw new Error('Not a RIFF WAV recording');
  let format;
  const chunks = [];
  for (let at = 12; at + 8 <= b.length;) {
    const id = b.toString('ascii', at, at + 4);
    const length = b.readUInt32LE(at + 4);
    const start = at + 8;
    if (start + length > b.length) throw new Error('Truncated WAV chunk');
    if (id === 'fmt ') {
      if (length < 16) throw new Error('Truncated WAV format');
      format = { code: b.readUInt16LE(start), channels: b.readUInt16LE(start + 2), rate: b.readUInt32LE(start + 4), align: b.readUInt16LE(start + 12), bits: b.readUInt16LE(start + 14) };
      if (format.code === 65534 && length >= 40) format.code = b.readUInt16LE(start + 24);
    }
    if (id === 'data') chunks.push(b.subarray(start, start + length));
    at = start + length + (length % 2);
  }
  if (!format || !chunks.length) throw new Error('WAV has no format or audio data');
  const { code, channels, rate, align, bits } = format;
  const width = bits / 8;
  if (!channels || !rate || align !== channels * width || !((code === 1 && [8, 16, 24, 32].includes(bits)) || (code === 3 && [32, 64].includes(bits)))) throw new Error('Unsupported WAV sample format');
  let peak = 0;
  let voiced = 0;
  let frames = 0;
  for (const data of chunks) {
    if (data.length % align) throw new Error('Incomplete WAV frame');
    for (let at = 0; at < data.length; at += align) {
      let framePeak = 0;
      for (let ch = 0; ch < channels; ch++) {
        const offset = at + ch * width;
        const sample = code === 3 ? (bits === 32 ? data.readFloatLE(offset) : data.readDoubleLE(offset)) : bits === 8 ? (data[offset] - 128) / 128 : data.readIntLE(offset, width) / (2 ** (bits - 1));
        if (!Number.isFinite(sample)) throw new Error('Invalid WAV sample');
        framePeak = Math.max(framePeak, Math.abs(sample));
      }
      peak = Math.max(peak, framePeak);
      if (framePeak > LEVEL) voiced++;
      frames++;
    }
  }
  if (!frames) throw new Error('Empty WAV recording');
  const voicedMs = voiced * 1000 / rate;
  return { peak, voicedMs, durationMs: frames * 1000 / rate, audible: peak > LEVEL && voicedMs > MIN_VOICED_MS };
}

// Sound the page did not start (source 'none': a notification, another app) is not the speaker's.
function caseResult(audible, feedback, noVoiceMessages, source) {
  if (audible && source !== 'none') return 'AUDIBLE';
  return feedback.length && feedback.every((text) => noVoiceMessages.includes(text)) ? 'REPORTED' : 'FAIL';
}

function resultCode(rows) {
  if (rows.some((r) => r.result === 'FAIL')) return 1;
  return rows.some((r) => r.result === 'REPORTED' || r.result === 'SKIPPED') ? 3 : 0;
}

module.exports = { measureWav, caseResult, resultCode };
