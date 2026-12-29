import { createContext, forwardRef, useContext, type ComponentRef, type ReactNode } from 'react';
import { Platform, StyleSheet, Text as RNText, type TextProps, type TextStyle } from 'react-native';

import { useSkin } from '@/lib/useSkin';

// The Text wrapper that applies the active theme's font. `variant`: 'title' =
// app title / header, 'word' = the word on the card, 'body' (default) = all other text. The theme's font
// (skin.fonts), font size (fontScale, fontSizeOffset, displayScale), letter spacing, line height and
// casing come from here; if the theme gives nothing (Neo-brutal body, Classic), the
// style passes through untouched (today's behaviour).
export type KTextVariant = 'title' | 'word' | 'body';

export type KTextProps = TextProps & { variant?: KTextVariant };

// Nested KText (one inside another in a text): the font, letter spacing, line height and casing
// are inherited from the outer text (RN), so the inner one does not set them. The context is the outer text's
// actual font (null = system font), so the inner one also omits fontWeight when needed.
const ParentFont = createContext<string | null | undefined>(undefined);

const DEFAULT_SIZE = 14;

// Android 15 and later: a text view breaks its lines by the drawn width of the letters, but React Native measures by their
// advance. Where the last letter leans out over its advance, a text in a box of its own width gets one line more than was
// measured, and that line is not drawn: "a víz" showed only "a" (4.3.6, Race day and Sweet). A no-break space at the end is
// measured too, and the leaning letter fits over it.
const LEANING_FONTS = new Set(['Pacifico', 'BarlowCondensed', 'BarlowCondensed-Bold', 'BarlowCondensed-ExtraBold', 'Bangers', 'PermanentMarker', 'Cormorant-MediumItalic']);
const LEANING_END = /[fqQTíÍ]$/;

/** `children` with room for its last letter, when it is plain text of several words. */
export function withEndRoom(children: ReactNode, family: string | null | undefined): ReactNode {
  if (Platform.OS !== 'android' || Platform.Version < 35 || !family) return children;
  const parts = Array.isArray(children) ? children : [children];
  if (!parts.every((part) => typeof part === 'string' || typeof part === 'number')) return children;
  const text = parts.join('');
  if (!/\S\s+\S/.test(text) || !(LEANING_FONTS.has(family) || LEANING_END.test(text))) return children;
  return `${text}\u00A0`;
}

const KText = forwardRef<ComponentRef<typeof RNText>, KTextProps>(function KText(
  { variant = 'body', style, children, ...rest },
  ref,
) {
  const { skin } = useSkin();
  const inherited = useContext(ParentFont);
  const nested = inherited !== undefined;
  const flat = StyleSheet.flatten(style) as TextStyle | undefined;
  const display = variant !== 'body';
  const themeFont = skin.fonts[variant];
  const family = flat?.fontFamily ?? (nested ? inherited : themeFont);

  const next: TextStyle = { ...flat };
  let changed = false;

  if (!nested && !flat?.fontFamily && themeFont) {
    next.fontFamily = themeFont;
    changed = true;
  }
  // One line: a bold part takes Jost-Bold.
  const bold = flat?.fontWeight === 'bold' || Number(flat?.fontWeight) >= 700;
  if (bold && skin.boldAs === 'jost' && family === 'Jost') {
    next.fontFamily = 'Jost-Bold';
    changed = true;
  }
  // Kitchen radio: the mockup's 600 (the translation) is closer to Bitter-Bold than to the regular face.
  if (skin.boldAs === 'bitter' && family === 'Bitter' && (bold || flat?.fontWeight === '600')) {
    next.fontFamily = 'Bitter-Bold';
    changed = true;
  }
  // Race day: the same, on its three weights.
  if (skin.boldAs === 'barlow' && family === 'BarlowCondensed' && (bold || flat?.fontWeight === '600')) {
    next.fontFamily = 'BarlowCondensed-Bold';
    changed = true;
  }
  if (skin.boldAs === 'karla' && family === 'Karla' && (bold || flat?.fontWeight === '600')) {
    next.fontFamily = 'Karla-Bold';
    changed = true;
  }
  // Sweet: the mockup sets its labels, buttons and numbers in 600 and 700. (Its Quicksand is not used:
  // there a lone "I" is a bare stroke, which a beginner took for a text cursor.)
  if (skin.boldAs === 'lexend' && family === 'Lexend' && (bold || flat?.fontWeight === '600')) {
    next.fontFamily = 'Lexend-SemiBold';
    changed = true;
  }
  // With a custom font fontWeight is left out: on Android it would otherwise fall back to the system font.
  if (family && next.fontWeight !== undefined) {
    delete next.fontWeight;
    changed = true;
  }

  const mult = skin.fontScale * (display ? skin.displayScale ?? 1 : 1);
  const offset = skin.fontSizeOffset ?? 0;
  const base = flat?.fontSize ?? (nested ? undefined : DEFAULT_SIZE);
  if ((mult !== 1 || offset !== 0) && base !== undefined) {
    next.fontSize = base * mult + offset;
    if (flat?.lineHeight) next.lineHeight = (flat.lineHeight * next.fontSize) / base;
    changed = true;
  }

  if (!nested) {
    const spacing = display || skin.spacingScope === 'all' ? skin.letterSpacing : 0;
    if (spacing !== 0 && flat?.letterSpacing === undefined) {
      next.letterSpacing = spacing;
      changed = true;
    }
    if (skin.lineHeight && flat?.lineHeight === undefined) {
      next.lineHeight = (next.fontSize ?? DEFAULT_SIZE) * skin.lineHeight;
      changed = true;
    }
    if (variant === 'word' && skin.wordRotate && flat?.transform === undefined) {
      next.transform = [{ rotate: `${skin.wordRotate}deg` }];
      changed = true;
    }
    if (flat?.textTransform === undefined) {
      if ((variant === 'title' && skin.uppercaseTitle) || (variant === 'word' && skin.uppercaseWord)) {
        next.textTransform = 'uppercase';
        changed = true;
      } else if (variant === 'title' && skin.lowercaseTitle) {
        next.textTransform = 'lowercase';
        changed = true;
      }
    }
  }

  return (
    <ParentFont.Provider value={family ?? null}>
      <RNText ref={ref} {...rest} style={changed ? next : style}>
        {nested ? children : withEndRoom(children, next.fontFamily)}
      </RNText>
    </ParentFont.Provider>
  );
});

export { KText, KText as Text };
