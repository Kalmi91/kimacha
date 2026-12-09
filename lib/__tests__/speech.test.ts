// a missing system voice must not turn into a wrong-language reading.

jest.mock('expo-speech', () => ({
  speak: jest.fn(),
  stop: jest.fn(),
  getAvailableVoicesAsync: jest.fn(),
}));

import { Platform } from 'react-native';
import * as Speech from 'expo-speech';
import { loadVoices, hasVoiceFor, speak, speakSequence, stop, missingVoiceLanguages, resetVoiceCache, voiceIdFor, speechTag } from '@/lib/speech';

const mocked = Speech as jest.Mocked<typeof Speech>;
afterEach(() => stop());

const withVoices = async (languages: string[]) => {
  resetVoiceCache();
  (mocked.speak as jest.Mock).mockClear();
  (mocked.getAvailableVoicesAsync as jest.Mock).mockResolvedValue(
    languages.map(language => ({ language })) as any,
  );
  await loadVoices();
};

describe('speech voices', () => {
  it('speaks in a language the device has a voice for', async () => {
    await withVoices(['en-US', 'hu-HU']);
    speak('fiútestvér', 'hu-HU');
    expect(mocked.speak).toHaveBeenCalledWith('fiútestvér', expect.objectContaining({ language: 'hu-HU' }));
  });

  it('stays silent instead of reading Hungarian with an English voice', async () => {
    await withVoices(['en-US', 'es-ES']);
    expect(hasVoiceFor('hu-HU')).toBe(false);
    speak('fiútestvér', 'hu-HU');
    expect(mocked.speak).not.toHaveBeenCalled();
    expect(missingVoiceLanguages()).toEqual(['hu']);
  });

  it('matches on the language, not the region', async () => {
    await withVoices(['hu-hu']);
    expect(hasVoiceFor('hu-HU')).toBe(true);
    expect(hasVoiceFor('hu')).toBe(true);
  });

  it('behaves as before when the platform lists no voices', async () => {
    await withVoices([]);
    speak('brother', 'en-US');
    expect(mocked.speak).toHaveBeenCalledWith('brother', expect.objectContaining({ language: 'en-US' }));
  });

  it('behaves as before when the voice query throws', async () => {
    resetVoiceCache();
    (mocked.speak as jest.Mock).mockClear();
    (mocked.getAvailableVoicesAsync as jest.Mock).mockRejectedValue(new Error('no tts'));
    await loadVoices();
    speak('brother', 'en-US');
    expect(mocked.speak).toHaveBeenCalledWith('brother', expect.objectContaining({ language: 'en-US' }));
  });

  it('never speaks empty text', async () => {
    await withVoices(['en-US']);
    speak('', 'en-US');
    expect(mocked.speak).not.toHaveBeenCalled();
  });
});

// second pass, 2026-08-22: expo-speech's Android module builds the locale
// with `Locale("hu-HU")`, which is NOT a BCP-47 parse, so the tag was dropped and
// the engine read Hungarian with the device's default voice. Android now gets the
// bare code, and a concrete voice id when the device names one.
describe('what actually reaches the engine', () => {
  const withVoiceList = async (voices: any[]) => {
    resetVoiceCache();
    (mocked.speak as jest.Mock).mockClear();
    (mocked.getAvailableVoicesAsync as jest.Mock).mockResolvedValue(voices);
    await loadVoices();
  };

  it('keeps the full tag on ios, where BCP-47 is what the API wants', async () => {
    // jest-expo runs this suite as ios; the android branch is asserted below.
    expect(Platform.OS).toBe('ios');
    await withVoiceList([{ language: 'hu-HU', identifier: 'hu-hu-x-kfl', quality: 'Default' }]);
    speak('fiútestvér', 'hu-HU');
    expect((mocked.speak as jest.Mock).mock.calls[0][1].language).toBe('hu-HU');
  });

  it('speaks German with the German voice: de-DE keeps its tag on ios and pins the device voice of the region', async () => {
    await withVoiceList([
      { language: 'en-US', identifier: 'en-us-x-sfg', quality: 'Default' },
      { language: 'de-AT', identifier: 'de-at-x-abc', quality: 'Default' },
      { language: 'de-DE', identifier: 'de-de-x-nfh', quality: 'Default' },
    ]);
    speak('der Hund', 'de-DE');
    const options = (mocked.speak as jest.Mock).mock.calls[0][1];
    expect(options.language).toBe('de-DE');
    expect(options.voice).toBe('de-de-x-nfh');
  });

  it('stays silent instead of reading German with an English voice', async () => {
    await withVoices(['en-US']);
    speak('der Hund', 'de-DE');
    expect(mocked.speak).not.toHaveBeenCalled();
    expect(missingVoiceLanguages()).toContain('de');
  });

  it('strips the region on android, where Locale("hu-HU") is unparsable', () => {
    const os = Platform.OS;
    // Platform.OS is a plain field at runtime, so the android branch is testable
    // from the ios project jest-expo gives us.
    (Platform as { OS: string }).OS = 'android';
    try {
      expect(speechTag('hu-HU')).toBe('hu');
      expect(speechTag('es-ES')).toBe('es');
      expect(speechTag('de-DE')).toBe('de');
    } finally {
      (Platform as { OS: string }).OS = os;
    }
  });

  it('pins the device voice for the language when there is one', async () => {
    await withVoiceList([
      { language: 'en-US', identifier: 'en-us-x-sfg', quality: 'Default' },
      { language: 'hu-HU', identifier: 'hu-hu-x-kfl', quality: 'Default' },
    ]);
    speak('fiútestvér', 'hu-HU');
    expect((mocked.speak as jest.Mock).mock.calls[0][1].voice).toBe('hu-hu-x-kfl');
  });

  it('prefers an enhanced voice over a default one', async () => {
    await withVoiceList([
      { language: 'hu-HU', identifier: 'hu-basic', quality: 'Default' },
      { language: 'hu-HU', identifier: 'hu-enhanced', quality: 'Enhanced' },
    ]);
    expect(voiceIdFor('hu-HU')).toBe('hu-enhanced');
  });

  it('sends no voice id when the platform listed none', async () => {
    await withVoiceList([]);
    speak('brother', 'en-US');
    expect((mocked.speak as jest.Mock).mock.calls[0][1].voice).toBeUndefined();
  });

  it('keeps the language of one card out of another card', async () => {
    await withVoiceList([
      { language: 'en-US', identifier: 'en-us-x-sfg', quality: 'Default' },
      { language: 'es-ES', identifier: 'es-es-x-eed', quality: 'Default' },
    ]);
    speak('el hermano', 'es-ES');
    speak('brother', 'en-US');
    const [first, second] = (mocked.speak as jest.Mock).mock.calls;
    expect(first[1].voice).toBe('es-es-x-eed');
    // English is no longer pinned, the LANGUAGE still separates the cards.
    expect(second[1].voice).toBeUndefined();
    expect(second[1].language).toBe('en-US');
  });
});

// A phone that owns several voices for one language must still get the region
// that was asked for: a Mexican learner is not served the Castilian voice.
describe('region-aware voice pick', () => {
  const withVoiceList = async (voices: any[]) => {
    resetVoiceCache();
    (mocked.speak as jest.Mock).mockClear();
    (mocked.getAvailableVoicesAsync as jest.Mock).mockResolvedValue(voices);
    await loadVoices();
  };

  const spanish = [
    { language: 'es-ES', identifier: 'es-es-x-eed', quality: 'Default' },
    { language: 'es-MX', identifier: 'es-mx-x-jfm', quality: 'Default' },
    { language: 'es-US', identifier: 'es-us-x-sfb', quality: 'Enhanced' },
  ];

  it('takes the exact region when the device has it', async () => {
    await withVoiceList(spanish);
    expect(voiceIdFor('es-MX')).toBe('es-mx-x-jfm');
    expect(voiceIdFor('es-ES')).toBe('es-es-x-eed');
  });

  it('falls back to the best voice of the language when the region is missing', async () => {
    await withVoiceList(spanish);
    expect(voiceIdFor('es-AR')).toBe('es-us-x-sfb'); // the enhanced one
  });

  it('still prefers enhanced inside the requested region', async () => {
    await withVoiceList([
      { language: 'es-MX', identifier: 'es-mx-basic', quality: 'Default' },
      { language: 'es-MX', identifier: 'es-mx-enhanced', quality: 'Enhanced' },
      { language: 'es-ES', identifier: 'es-es-enhanced', quality: 'Enhanced' },
    ]);
    expect(voiceIdFor('es-MX')).toBe('es-mx-enhanced');
  });

  // English keeps the device's default voice, no pinning.
  it('never pins an english voice', async () => {
    await withVoiceList([
      { language: 'en-US', identifier: 'en-us-enhanced', quality: 'Enhanced' },
      { language: 'en-GB', identifier: 'en-gb-basic', quality: 'Default' },
    ]);
    expect(hasVoiceFor('en-US')).toBe(true);
    expect(voiceIdFor('en-US')).toBeUndefined();
    expect(voiceIdFor('en-GB')).toBeUndefined();
  });

  it('counts an identifier-less voice as the language being present, but pins nothing', async () => {
    await withVoiceList([{ language: 'hu-HU', identifier: '', quality: 'Default' }]);
    expect(hasVoiceFor('hu-HU')).toBe(true);
    expect(voiceIdFor('hu-HU')).toBeUndefined();
  });
});

// User feedback (`word:¿Cuándo comes?`): "the s seems to get dropped".
describe('final consonant clipping on android', () => {
  it('pads the utterance on android so a closing /s/ is not cut off', async () => {
    await withVoices(['es-MX']);
    const os = Platform.OS;
    (Platform as { OS: string }).OS = 'android';
    try {
      speak('¿Cuándo comes?', 'es-MX');
      expect((mocked.speak as jest.Mock).mock.calls[0][0]).toBe('¿Cuándo comes? ');
    } finally {
      (Platform as { OS: string }).OS = os;
    }
  });

  it('sends the text unchanged on ios, which does not clip', async () => {
    await withVoices(['es-MX']);
    const os = Platform.OS;
    (Platform as { OS: string }).OS = 'ios';
    try {
      speak('¿Cuándo comes?', 'es-MX');
      expect((mocked.speak as jest.Mock).mock.calls[0][0]).toBe('¿Cuándo comes?');
    } finally {
      (Platform as { OS: string }).OS = os;
    }
  });
});

// Web feedback 827: "az apa" / "nagy" were quiet and clipped in the dictation game on the web build.
describe('short Hungarian words on web', () => {
  it('pads the utterance on web like on android, so a short word is not cut off', async () => {
    await withVoices(['hu-HU']);
    const os = Platform.OS;
    const synth = Object.getOwnPropertyDescriptor(globalThis, 'speechSynthesis');
    (Platform as { OS: string }).OS = 'web';
    Object.defineProperty(globalThis, 'speechSynthesis', { value: {}, configurable: true });
    try {
      speak('nagy', 'hu-HU');
      expect((mocked.speak as jest.Mock).mock.calls[0][0]).toBe('nagy ');
    } finally {
      (Platform as { OS: string }).OS = os;
      if (synth) Object.defineProperty(globalThis, 'speechSynthesis', synth);
      else Reflect.deleteProperty(globalThis, 'speechSynthesis');
    }
  });
});

// the headless browser test of the web build must not make sound on the machine.
describe('headless browser on web', () => {
  const onWebWithUserAgent = async (userAgent: string, fn: () => Promise<void>) => {
    const os = Platform.OS;
    const nav = Object.getOwnPropertyDescriptor(globalThis, 'navigator');
    const synth = Object.getOwnPropertyDescriptor(globalThis, 'speechSynthesis');
    (Platform as { OS: string }).OS = 'web';
    Object.defineProperty(globalThis, 'navigator', { value: { userAgent }, configurable: true });
    Object.defineProperty(globalThis, 'speechSynthesis', { value: {}, configurable: true });
    try {
      await fn();
    } finally {
      (Platform as { OS: string }).OS = os;
      if (nav) Object.defineProperty(globalThis, 'navigator', nav);
      else delete (globalThis as { navigator?: unknown }).navigator;
      if (synth) Object.defineProperty(globalThis, 'speechSynthesis', synth);
      else Reflect.deleteProperty(globalThis, 'speechSynthesis');
    }
  };
  const tick = () => new Promise((resolve) => setTimeout(resolve, 0));
  const HEADLESS = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) HeadlessChrome/140.0.0.0 Safari/537.36';
  const CHROME = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Safari/537.36';

  it('stays silent in headless Chrome but still reports the word as done', async () => {
    await withVoices(['es-MX']);
    await onWebWithUserAgent(HEADLESS, async () => {
      const onDone = jest.fn();
      speak('hola', 'es-MX', { onDone });
      await tick();
      expect(mocked.speak).not.toHaveBeenCalled();
      expect(onDone).toHaveBeenCalledTimes(1);
    });
  });

  it('stays silent for a mixed-language run and still ends it', async () => {
    await withVoices(['es-MX', 'hu-HU']);
    await onWebWithUserAgent(HEADLESS, async () => {
      const onEnd = jest.fn();
      speakSequence([{ text: 'hola', locale: 'es-MX' }, { text: 'szia', locale: 'hu-HU' }], onEnd);
      await tick();
      expect(mocked.speak).not.toHaveBeenCalled();
      expect(onEnd).toHaveBeenCalledTimes(1);
    });
  });

  it('still speaks in a normal desktop Chrome', async () => {
    await withVoices(['es-MX']);
    await onWebWithUserAgent(CHROME, async () => {
      speak('hola', 'es-MX');
      expect(mocked.speak).toHaveBeenCalledTimes(1);
    });
  });
});

describe('speakSequence: pitch and the stop callback', () => {
  it('passes the pitch of a segment on to the engine, and sends none for a segment without one', async () => {
    await withVoices(['es-MX']);
    speakSequence([{ text: 'hola', locale: 'es-MX', pitch: 1.15 }]);
    expect((mocked.speak as jest.Mock).mock.calls[0][1]).toMatchObject({ pitch: 1.15 });
    (mocked.speak as jest.Mock).mockClear();
    speakSequence([{ text: 'hola', locale: 'es-MX' }]);
    expect((mocked.speak as jest.Mock).mock.calls[0][1]).not.toHaveProperty('pitch');
  });

  it('a segment that is cut off reports it through onStopped; the natural end goes through onEnd', async () => {
    await withVoices(['es-MX']);
    const onEnd = jest.fn();
    const onStopped = jest.fn();
    speakSequence([{ text: 'hola', locale: 'es-MX' }], onEnd, onStopped);
    const options = (mocked.speak as jest.Mock).mock.calls[0][1];
    options.onStopped();
    expect(onStopped).toHaveBeenCalledTimes(1);
    expect(onEnd).not.toHaveBeenCalled();
    options.onDone();
    expect(onEnd).not.toHaveBeenCalled(); // a late end event cannot complete a stopped recording
    speakSequence([{ text: 'hola', locale: 'es-MX' }], onEnd, onStopped);
    (mocked.speak as jest.Mock).mock.calls[1][1].onDone();
    expect(onEnd).toHaveBeenCalledTimes(1);
  });
});
