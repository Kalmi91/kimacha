import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from 'react';
import { Text } from '@/components/KText';
import Colors from '@/constants/Colors';
import { useTheme } from '@/lib/ThemeContext';
import GlossText from '@/components/games/GlossText';
import { normalizeWordToken } from '@/data/words';
import type { Level } from '@/data/words';
import { cumulativeCorpusWordIds } from '@/lib/games/content';
import type { GlossInfo } from '@/lib/games/gloss';
import { formGlosses } from '@/lib/grammar/formGlosses';
import { buildLevelGlossMap, glossLevelSupported } from '@/lib/grammar/glossLevel';

// Tap-to-translate for a grammar lesson: the provider knows the lesson (level, glossary, languages) and owns the one
// bubble; `GlossRuns` turns the tappable words of a Spanish text into nested, tappable <Text>. It goes where a screen
// writes a Spanish text as the child of a <Text>; outside a provider (other screens) it renders the text unchanged.

interface Ctx {
  mapFor: (text: string) => Map<string, GlossInfo>;
  open: (info: GlossInfo) => void;
}

const LessonGlossContext = createContext<Ctx | null>(null);

export const useLessonGloss = (): Ctx | null => useContext(LessonGlossContext);

interface ProviderProps {
  lesson: { level: Level; glossary?: { word: string; gloss: Record<string, string | undefined> }[] } | null | undefined;
  learnedLang: string;
  contentLang: string;
  children: ReactNode;
}

export function LessonGlossProvider({ lesson, learnedLang, contentLang, children }: ProviderProps) {
  const [shown, setShown] = useState<GlossInfo | null>(null);
  const supported = !!lesson && glossLevelSupported(learnedLang);
  const level = lesson?.level;
  const glossaryList = lesson?.glossary;
  const ctx = useMemo<Ctx | null>(() => {
    if (!supported || !level) return null;
    const cache = new Map<string, Map<string, GlossInfo>>();
    const glossary: Record<string, Record<string, string>> = {};
    for (const g of glossaryList ?? []) {
      const gloss: Record<string, string> = {};
      for (const [k, v] of Object.entries(g.gloss)) if (v) gloss[k] = v;
      glossary[normalizeWordToken(g.word)] = gloss;
    }
    const shared = formGlosses(learnedLang);
    const knownWordIds = cumulativeCorpusWordIds(level, learnedLang);
    return {
      mapFor: (text) => {
        let map = cache.get(text);
        if (!map) {
          map = buildLevelGlossMap(text, { lessonLevel: level, learnedLang, nativeLang: contentLang, glossary, shared, knownWordIds });
          cache.set(text, map);
        }
        return map;
      },
      open: (info) => setShown(learnedLang === 'hu' ? withoutArticle(info) : info),
    };
  }, [supported, level, glossaryList, learnedLang, contentLang]);
  const close = useCallback(() => setShown(null), []);
  return (
    <LessonGlossContext.Provider value={ctx}>
      {children}
      {ctx ? <GlossText text="" glosses={EMPTY} learnedLang={learnedLang} disableTap forceOpen={shown} onForceClose={close} /> : null}
    </LessonGlossContext.Provider>
  );
}

// The deck's Hungarian nouns carry their article ("az alma"); a lesson shows and says the word alone.
const withoutArticle = (info: GlossInfo): GlossInfo => ({ ...info, learned: info.learned.replace(/^az? (?=\p{L})/u, '') });

const EMPTY = new Map<string, GlossInfo>();

function runsOf(ctx: Ctx | null, colors: (typeof Colors)['light'], text: string, keepColor = false): ReactNode {
  if (!ctx) return text;
  const map = ctx.mapFor(text);
  if (map.size === 0) return text;
  return (
    <>
      {text.split(/(\s+)/).map((part, i) => {
        if (!/\S/.test(part)) return part;
        const info = map.get(normalizeWordToken(part));
        if (!info) return part;
        const style = info.isNew
          ? { ...(keepColor ? null : { color: colors.tabIconDefault }), textDecorationLine: 'underline' as const, textDecorationStyle: 'dotted' as const }
          : undefined;
        return (
          <Text key={i} testID="gloss-word" onPress={() => ctx.open(info)} suppressHighlighting style={style}>
            {part}
          </Text>
        );
      })}
    </>
  );
}

/**
 * A Spanish text as the child of a <Text>: its tappable words are nested tappable <Text>, the rest stays plain.
 * `keepColor`: the words keep the parent's colour (on a coloured ground, or where the colour itself says something).
 */
export function GlossRuns({ text, keepColor }: { text: string; keepColor?: boolean }) {
  const ctx = useContext(LessonGlossContext);
  const { theme } = useTheme();
  return <>{runsOf(ctx, Colors[theme], text, keepColor)}</>;
}

/**
 * One word of a hand-marked text ("S[i]guió"): `children` is the already styled word (marked letters and all), `sentence` the
 * whole bare text the word belongs to (so the name rule sees its place). Tappable like a GlossRuns word, else unchanged.
 */
export function GlossWord({ sentence, word, children }: { sentence: string; word: string; children: ReactNode }) {
  const ctx = useContext(LessonGlossContext);
  const { theme } = useTheme();
  const info = ctx?.mapFor(sentence).get(normalizeWordToken(word));
  if (!ctx || !info) return <>{children}</>;
  const style = info.isNew
    ? { color: Colors[theme].tabIconDefault, textDecorationLine: 'underline' as const, textDecorationStyle: 'dotted' as const }
    : undefined;
  return (
    <Text testID="gloss-word" onPress={() => ctx.open(info)} suppressHighlighting style={style}>
      {children}
    </Text>
  );
}

/** The same as a function, for a component that must keep a plain string child outside a lesson (the text itself, no wrapper). */
export function useGlossNodes(): (text: string) => ReactNode {
  const ctx = useContext(LessonGlossContext);
  const { theme } = useTheme();
  return (text) => runsOf(ctx, Colors[theme], text);
}
