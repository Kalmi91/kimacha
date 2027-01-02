import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';
import { Platform, useColorScheme as useSystemScheme } from 'react-native';

import Colors from '@/constants/Colors';
import { DEFAULT_GRAMMAR_PALETTE, type GrammarPaletteId } from '@/constants/GrammarPalettes';
import {
  DEFAULT_SKIN_MIX,
  legacySkinFor,
  resolveMode,
  SKINS,
  START_SKIN,
  type SkinMix,
  type SkinSelection,
} from '@/constants/Skins';
import { getDb } from '@/lib/database';
import { colorsSourceOf, modesOfSource, themeKeyFor } from '@/lib/skinTheme';
import { getWebTestParams } from '@/lib/webTestHooks';

type Theme = 'light' | 'dark';
type ThemeOverride = Theme | 'system';
// For a brutalist palette `theme` is the `<palette>-light|dark` key
// (Colors['brand-light'] ...), so existing `Colors[theme]` callers switch
// without any rewrite; for classic it stays today's 'light' | 'dark'. The mode
// (paper / ink) follows the Auto / Light / Dark setting.
// The other themes use the `<theme-id>-<mode>` key (constants/Skins.ts); for a
// single-mode theme the mode belongs to the theme and Auto / Light / Dark has no effect.
export type ThemeKey = keyof typeof Colors;

// Exported: the live preview of My mix (app/theme-mix.tsx) overrides the context with the draft mix.
export const ThemeContext = createContext<{
  theme: ThemeKey;
  override: ThemeOverride;
  setOverride: (o: ThemeOverride) => void;
  grammarPalette: GrammarPaletteId;
  setGrammarPalette: (p: GrammarPaletteId) => void;
  // the active theme (the saved one, or for a legacy user the one derived from the palette),
  // the four sources of My mix, and their setters (which also persist to the db).
  skin: SkinSelection;
  setSkin: (s: SkinSelection) => void;
  skinMix: SkinMix;
  setSkinMix: (m: SkinMix) => void;
  // A brand-new user (no finished onboarding, no saved theme) sees START_SKIN: the start screens ask for it,
  // and leaving the theme step without a tap saves it. Anyone else is left as they are.
  startFresh?: () => void;
  keepStartSkin?: () => void;
}>({
  theme: 'dark',
  override: 'system',
  setOverride: () => {},
  grammarPalette: DEFAULT_GRAMMAR_PALETTE,
  setGrammarPalette: () => {},
  skin: 'brutal',
  setSkin: () => {},
  skinMix: DEFAULT_SKIN_MIX,
  setSkinMix: () => {},
});

// Web only: the local DB is empty until the saved progress is there, so the last look is kept beside it.
const LAST_LOOK_KEY = 'kimacha-last-look';
type LastLook = { skin: SkinSelection; mode: ThemeOverride };
function readLastLook(): LastLook | null {
  try {
    const last = Platform.OS === 'web' ? (JSON.parse(localStorage.getItem(LAST_LOOK_KEY) ?? 'null') as LastLook | null) : null;
    return last && last.skin in SKINS && ['light', 'dark', 'system'].includes(last.mode) ? last : null;
  } catch {
    return null;
  }
}
function keepLastLook(last: LastLook) {
  try {
    if (Platform.OS === 'web') localStorage.setItem(LAST_LOOK_KEY, JSON.stringify(last));
  } catch {
    // only the look of the next loading screen depends on it
  }
}

// `newVisitor`: the caller knows this is a first run (the web welcome screens, the app before its onboarding).
// `lastLook`: the saved progress is not here yet (the web gate loads it), so the look this browser showed last is used until then.
// `onReady` fires once the saved look and the Auto / Light / Dark choice are read; the app keeps its splash up until then (no wrong-scheme frame).
export function ThemeProvider({ children, onReady, newVisitor, lastLook }: { children: ReactNode; onReady?: () => void; newVisitor?: boolean; lastLook?: boolean }) {
  const raw = useSystemScheme();
  const systemScheme: Theme = raw === 'light' ? 'light' : 'dark';
  const [modeRead, setModeRead] = useState(() => !!getWebTestParams()?.mode);
  const [skinRead, setSkinRead] = useState(false);
  const ready = modeRead && skinRead;
  const [override, setOverrideState] = useState<ThemeOverride>(() => getWebTestParams()?.mode ?? 'system');
  const [grammarPalette, setPalette] = useState<GrammarPaletteId>(DEFAULT_GRAMMAR_PALETTE);
  // null = no theme chosen yet: the legacy (palette-based) behavior, see legacySkinFor.
  const [chosenSkin, setChosenSkin] = useState<SkinSelection | null>(null);
  const [skinMix, setMix] = useState<SkinMix>(DEFAULT_SKIN_MIX);
  const [fresh, setFresh] = useState(false);
  const skin: SkinSelection = chosenSkin ?? (fresh ? START_SKIN : legacySkinFor(grammarPalette));
  const source = colorsSourceOf(skin, skinMix);
  const mode: Theme = resolveMode(modesOfSource(source), override, systemScheme);
  const theme: ThemeKey = themeKeyFor(source, mode, grammarPalette);

  useEffect(() => {
    let alive = true;
    // the saved Auto / Light / Dark choice; a web-test URL mode wins
    if (!getWebTestParams()?.mode) {
      getDb()
        .getThemeMode()
        .then(m => {
          if (alive) setOverrideState(prev => (prev === 'system' ? m : prev));
        })
        .catch(() => {
          // a failed read keeps following the device
        })
        .finally(() => {
          if (alive) setModeRead(true);
        });
    }
    getDb()
      .getGrammarPalette()
      .then(p => {
        if (alive) setPalette(p);
      })
      .catch(() => {
        // a failed read keeps the default palette
      });
    getDb()
      .getSkin()
      .then(s => {
        if (!alive) return;
        const last = lastLook && !s ? readLastLook() : null;
        setChosenSkin(last?.skin ?? s);
        if (last) setOverrideState(last.mode);
      })
      .catch(() => {
        // a failed read keeps the default skin
      })
      .finally(() => {
        if (alive) setSkinRead(true);
      });
    getDb()
      .getSkinMix()
      .then(m => {
        if (alive && m) setMix(m);
      })
      .catch(() => {
        // a failed read keeps the default skin mix
      });
    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- read once
  }, []);

  useEffect(() => {
    if (chosenSkin && ready) keepLastLook({ skin: chosenSkin, mode: override });
  }, [chosenSkin, override, ready]);

  useEffect(() => {
    if (ready) onReady?.();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready]);

  const setOverride = (o: ThemeOverride) => {
    setOverrideState(o);
    getDb().setThemeMode(o).catch(() => {
      // the choice is already applied; a failed write only means it is not remembered
    });
  };

  const setGrammarPalette = (p: GrammarPaletteId) => {
    setPalette(p);
    getDb().setGrammarPalette(p).catch(() => {
      // the choice is already applied; a failed write only means it is not remembered
    });
  };

  const setSkin = (s: SkinSelection) => {
    setChosenSkin(s);
    getDb().setSkin(s).catch(() => {
      // the choice is already applied; a failed write only means it is not remembered
    });
  };

  const setSkinMix = (m: SkinMix) => {
    setMix(m);
    getDb().setSkinMix(m).catch(() => {
      // the choice is already applied; a failed write only means it is not remembered
    });
  };

  const startFresh = useCallback(() => {
    Promise.all([getDb().getOnboarding(), getDb().getSkin()])
      .then(([onboarded, saved]) => {
        if (!onboarded && !saved) setFresh(true);
      })
      .catch(() => {
        // a failed read keeps the default look
      });
  }, []);
  useEffect(() => {
    if (newVisitor) startFresh();
  }, [newVisitor, startFresh]);
  const keepStartSkin = () => {
    if (fresh && !chosenSkin) setSkin(START_SKIN);
  };

  return (
    <ThemeContext.Provider
      value={{ theme, override, setOverride, grammarPalette, setGrammarPalette, skin, setSkin, skinMix, setSkinMix, startFresh, keepStartSkin }}
    >
      {children}
    </ThemeContext.Provider>
  );
}

export function useTheme() {
  return useContext(ThemeContext);
}
