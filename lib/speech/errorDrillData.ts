import type { Drill } from '@/lib/speech/errorDrill';

// The drill's data (data/speech/error-drill.json) is read here and nowhere else, and only when the drill screen opens: the Speak tab,
// its list and the app start never touch it (memory rule of the repo). `require` inside the function keeps the bundler from pulling
// the file into the startup path; the module system caches it after the first load.
export function loadErrorDrill(): Drill {
  return require('@/data/speech/error-drill.json') as Drill;
}
