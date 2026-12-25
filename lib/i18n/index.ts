import en from './en';
import es from './es';
import hu from './hu';
import de from './de';

type Strings = typeof en;

const LANGS: Record<string, Strings> = { en, es, hu, de };

let current: Strings = en;
let currentCode = 'en';

// The web DB lives in memory, so on the next visit the language is not known until a sign-in restores it: setLanguage()
// remembers the last one here, and the web gate (components/cloud/CloudGate.tsx) falls back on it (gateLanguage).
export const UI_LANG_KEY = 'kimacha.uiLang';

// the interface language is now the pair's
// SOURCE language (onboarding.source), not always English; setLanguage() now
// really switches, it is no longer a no-op. app/_layout.tsx calls it with the
// source loaded at startup, app/onboarding.tsx on choosing, the Settings
// direction-switch row on switching.
export function initI18n() {}

export function t(): Strings {
  return current;
}

// Switches only to the languages of the supported pairs (lib/languages.ts supportedPairs);
// an unknown code falls back to English, so the UI never stays empty.
// It does NOT notify the listeners by itself (see notifyLanguageChange below): the
// onboarding also calls this between its own steps, as a live preview, and the
// remount that the notify triggers (app/_layout.tsx) would destroy the
// OnboardingScreen's own `step` state.
export function setLanguage(code: string) {
  current = LANGS[code] ?? en;
  currentCode = code;
  try {
    localStorage.setItem(UI_LANG_KEY, code);
  } catch {
    // native or blocked site data: nothing to remember
  }
}

// null = none stored (or not one of LANGS).
export function rememberedLanguage(key: string = UI_LANG_KEY): string | null {
  try {
    const code = localStorage.getItem(key);
    return code !== null && code in LANGS ? code : null;
  } catch {
    return null;
  }
}

// What the visitor picked in the gate's own language row (components/cloud/GateLanguages.tsx); it beats every guess below.
const GATE_LANG_KEY = 'kimacha.gateLang';

export function chooseGateLanguage(code: string) {
  setLanguage(code);
  try {
    localStorage.setItem(GATE_LANG_KEY, code);
  } catch {
    // blocked site data: the choice lasts for this visit
  }
}

// The web gate's language, before any progress is loaded. A supported browser language other than English comes first: the remembered
// one is only the last pair's source, so a Hungarian who tried English to Spanish would meet an English sign-in. An English browser
// says little (it is the usual default), so there the remembered one decides.
export function gateLanguage(browserLang: string | null | undefined): string {
  const chosen = rememberedLanguage(GATE_LANG_KEY);
  if (chosen) return chosen;
  const code = browserLang?.slice(0, 2).toLowerCase() ?? '';
  return code !== 'en' && code in LANGS ? code : (rememberedLanguage() ?? 'en');
}

export function currentLanguage(): string {
  return currentCode;
}

// The Settings direction-switch row calls this AFTER setLanguage() (not setLanguage
// itself), so that only a COMMITTED switch triggers the remount of the whole tree
// (app/_layout.tsx `key={langVersion}`), a trial switch during onboarding does not.
type Listener = () => void;
const listeners = new Set<Listener>();

export function subscribeLanguage(fn: Listener): () => void {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

export function notifyLanguageChange() {
  listeners.forEach((fn) => fn());
}

// the usage toasts (milestone, daily greeting, midnight
// rollover) speak the language being LEARNED (the pair's target), not the UI
// language. Now that both en-es and es-en exist, this reads whichever
// language's `usage` block the caller asks for (the active pair's target).
export function stringsFor(code: string): Pick<Strings, 'usage'> {
  return LANGS[code] ?? es;
}
