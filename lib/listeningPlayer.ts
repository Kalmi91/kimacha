// The expo-audio player of the bundled listening recording (assets/listening/{es-greetings,en-greetings,es-taxi,es-lo,es-gustar,es-taco,es-historia-1,es-historia-2,es-historia-3,es-historia-4,es-historia-5,hu-piac,hu-alberlet,de-kuchen,de-platz,de-trompete,de-gehalt,de-hecke}.mp3). expo-audio and
// the asset are required lazily and in their own module, like lib/voiceSamplePlayer.ts, so nothing touches the native module on
// import and a jest test stubs this file. Metro needs the literal path, so there is one require per item id.
import type { AudioPlayer } from 'expo-audio';

export function makeListeningPlayer(id: string): AudioPlayer {
  const { createAudioPlayer } = require('expo-audio') as typeof import('expo-audio');
  if (id === 'en-greetings') return createAudioPlayer(require('../assets/listening/en-greetings.mp3'));
  if (id === 'es-taxi') return createAudioPlayer(require('../assets/listening/es-taxi.mp3'));
  if (id === 'es-lo') return createAudioPlayer(require('../assets/listening/es-lo.mp3'));
  if (id === 'es-gustar') return createAudioPlayer(require('../assets/listening/es-gustar.mp3'));
  if (id === 'es-taco') return createAudioPlayer(require('../assets/listening/es-taco.mp3'));
  if (id === 'es-historia-1') return createAudioPlayer(require('../assets/listening/es-historia-1.mp3'));
  if (id === 'es-historia-2') return createAudioPlayer(require('../assets/listening/es-historia-2.mp3'));
  if (id === 'es-historia-3') return createAudioPlayer(require('../assets/listening/es-historia-3.mp3'));
  if (id === 'es-historia-4') return createAudioPlayer(require('../assets/listening/es-historia-4.mp3'));
  if (id === 'es-historia-5') return createAudioPlayer(require('../assets/listening/es-historia-5.mp3'));
  if (id === 'hu-piac') return createAudioPlayer(require('../assets/listening/hu-piac.mp3'));
  if (id === 'hu-alberlet') return createAudioPlayer(require('../assets/listening/hu-alberlet.mp3'));
  if (id === 'de-kuchen') return createAudioPlayer(require('../assets/listening/de-kuchen.mp3'));
  if (id === 'de-platz') return createAudioPlayer(require('../assets/listening/de-platz.mp3'));
  if (id === 'de-trompete') return createAudioPlayer(require('../assets/listening/de-trompete.mp3'));
  if (id === 'de-gehalt') return createAudioPlayer(require('../assets/listening/de-gehalt.mp3'));
  if (id === 'de-hecke') return createAudioPlayer(require('../assets/listening/de-hecke.mp3'));
  return createAudioPlayer(require('../assets/listening/es-greetings.mp3'));
}
