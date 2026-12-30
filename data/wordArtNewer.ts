// Drawings of the five looks that changed after the last APK. The old file stays in assets/word-art/<look>, because that folder lies
// in the APK and counts as native code (scripts/app-update.mjs); the new one is in assets/word-art-newer/<look>, so a JS update can
// carry it. Before the next APK: move the files over the old ones, point data/wordArt<Look><n>.ts there and empty this list.
import type { WORD_ART_LOOKS } from './wordArtLooks';

type Looks = typeof WORD_ART_LOOKS;

export const WORD_ART_NEWER: { [look in keyof Looks]?: Looks[look] } = {
  line: {
    quiet: { get source() { return require('../assets/word-art-newer/line/quiet.webp'); } },
    bat: { get source() { return require('../assets/word-art-newer/line/bat.webp'); } },
  },
  sweet: {
    quiet: { get source() { return require('../assets/word-art-newer/sweet/quiet.webp'); } },
    bat: { get source() { return require('../assets/word-art-newer/sweet/bat.webp'); } },
  },
  radio: {
    quiet: { get source() { return require('../assets/word-art-newer/radio/quiet.webp'); } },
    bat: { get source() { return require('../assets/word-art-newer/radio/bat.webp'); } },
  },
  folk: {
    quiet: { get source() { return require('../assets/word-art-newer/folk/quiet.webp'); } },
    bat: { get source() { return require('../assets/word-art-newer/folk/bat.webp'); } },
  },
  race: { bat: { get source() { return require('../assets/word-art-newer/race/bat.webp'); } } },
};
