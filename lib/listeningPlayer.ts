// The bundled listening recordings (assets/listening/<id>.mp3) and the expo-audio player of one of them (the Speak tab). expo-audio
// and the assets are required lazily and in their own module, like lib/voiceSamplePlayer.ts, so nothing touches the native module on
// import and a jest test stubs this file. Metro needs the literal path, so there is one require per item id.
import type { AudioPlayer } from 'expo-audio';

import { otherAudioStarts } from '@/lib/listening/audioInterrupt';
import { playedSince, type PlayMark } from '@/lib/listening/progress';
import { addListenedSeconds } from '@/lib/usageTimer';

const FILES: Record<string, () => number> = {
  'es-greetings': () => require('../assets/listening/es-greetings.mp3'),
  'en-greetings': () => require('../assets/listening/en-greetings.mp3'),
  'es-taxi': () => require('../assets/listening/es-taxi.mp3'),
  'es-lo': () => require('../assets/listening/es-lo.mp3'),
  'es-gustar': () => require('../assets/listening/es-gustar.mp3'),
  'es-taco': () => require('../assets/listening/es-taco.mp3'),
  'es-historia-1': () => require('../assets/listening/es-historia-1.mp3'),
  'es-historia-2': () => require('../assets/listening/es-historia-2.mp3'),
  'es-historia-3': () => require('../assets/listening/es-historia-3.mp3'),
  'es-historia-4': () => require('../assets/listening/es-historia-4.mp3'),
  'es-historia-5': () => require('../assets/listening/es-historia-5.mp3'),
  'es-carro': () => require('../assets/listening/es-carro.mp3'),
  'es-receta': () => require('../assets/listening/es-receta.mp3'),
  'es-radio': () => require('../assets/listening/es-radio.mp3'),
  'es-maleta': () => require('../assets/listening/es-maleta.mp3'),
  'es-pozole': () => require('../assets/listening/es-pozole.mp3'),
  'es-gerente': () => require('../assets/listening/es-gerente.mp3'),
  'es-testamento': () => require('../assets/listening/es-testamento.mp3'),
  'hu-piac': () => require('../assets/listening/hu-piac.mp3'),
  'hu-alberlet': () => require('../assets/listening/hu-alberlet.mp3'),
  'hu-erkezes': () => require('../assets/listening/hu-erkezes.mp3'),
  'en-cafe': () => require('../assets/listening/en-cafe.mp3'),
  'en-suitcase': () => require('../assets/listening/en-suitcase.mp3'),
  'en-upstairs': () => require('../assets/listening/en-upstairs.mp3'),
  'en-car': () => require('../assets/listening/en-car.mp3'),
  'en-speech': () => require('../assets/listening/en-speech.mp3'),
};

/** The asset of an item (an unknown id gives the greetings). */
export const listeningAsset = (id: string): number => (FILES[id] ?? FILES['es-greetings'])();

export function makeListeningPlayer(id: string): AudioPlayer {
  const { createAudioPlayer } = require('expo-audio') as typeof import('expo-audio');
  const player = createAudioPlayer(listeningAsset(id));
  // the Listening player pauses when this one starts
  let playing = false;
  // and what it plays is learning time, without a touch too
  let mark: PlayMark | null = null;
  player.addListener('playbackStatusUpdate', (s) => {
    const at = Date.now();
    if (mark) addListenedSeconds(playedSince(mark, at, s.currentTime));
    mark = s.playing && !s.didJustFinish ? { at, position: s.currentTime, rate: s.playbackRate || 1 } : null;
    if (s.playing && !playing) otherAudioStarts();
    playing = s.playing;
  });
  return player;
}
