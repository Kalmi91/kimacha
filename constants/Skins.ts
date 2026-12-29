// the data of the theme engine. A theme (skin) = colors (per mode) + shape +
// font + decor id. Colors, shape and font names are taken 1:1 from the theme design
// table, except for adjustments made for the contrast rule. The font names are strings:
// loading (useFonts) is done by constants/Fonts.ts under the same names.
import { BASE, ON_FILL, PALETTE_FILLS, type FillPaletteId, type GrammarPaletteId } from './GrammarPalettes';
import { FOLK_NIGHT } from './folkNight';

export type SkinMode = 'light' | 'dark';

export type SkinId =
  | 'brutal' | 'deco' | 'loteria' | 'senior' | 'konnyu' | 'retro95' | 'y2k' | 'kawaii'
  | 'gamer' | 'botanikus' | 'zen' | 'diszlexia' | 'szocreal' | 'plakat' | 'csillampony'
  | 'bauhaus' | 'popart' | 'szecesszio' | 'kalocsai' | 'memphis' | 'kodex' | 'graffiti'
  | 'ukiyoe' | 'night' | 'vonal' | 'edes' | 'radio' | 'verseny' | 'nepi' | 'classic';

export type SkinGroupId = 'looks' | 'ajanlott' | 'muveszet' | 'kultura' | 'hangulat' | 'olvasas';

// Color role: the color of the shape (frame, shadow) is given by a role, so "My mix" (colors from one
// theme, shape from another) also gets a good color.
export type ColorRole = 'ink' | 'a' | 'b' | 'c' | 'border';

export type CornerRadii = [number, number, number, number]; // top-left, top-right, bottom-right, bottom-left

// bg = screen background, paper = card, ink = text (+ frame), mu = muted text,
// a = primary fill, onA = text on a, b / c = second / third color (onB = text
// on b), border = the frame's own color (where it is not ink), extra = theme-specific colors
// (sticker, dot, wave, flower colors ...).
export type SkinColors = {
  bg: string;
  paper: string;
  ink: string;
  mu: string;
  a: string;
  onA: string;
  b?: string;
  onB?: string;
  c?: string;
  border?: string;
  extra?: Record<string, string>;
};

export type SkinShape = {
  borderWidth: number;
  borderStyle: 'solid' | 'dashed';
  radius: number | CornerRadii;
  buttonRadius: number | CornerRadii;
  shadowOffset: number;
  // The color of the frame / shadow (a role). Default: ink.
  borderColor?: ColorRole;
  shadowColor?: ColorRole;
  // Read by the decor layer: double frame, 3D edge, stacked buttons.
  doubleFrame?: boolean;
  bevel?: boolean;
  buttonsStacked?: boolean;
  // kalocsai: the frame of the secondary (paper-filled) button in this color; default: shape.borderColor.
  secondaryBorderColor?: ColorRole;
  // night: the continuous progress bar's height and corner (read with colors.extra.progressTrack / progressFill).
  barHeight?: number;
  barRadius?: number;
  // verseny: the push buttons are parallelograms leaning right, this many px at each side (components/SlantFill.tsx).
  slant?: number;
};

export type SkinFonts = { title: string | null; word: string | null; body: string | null };

export type Skin = {
  // 'mix' only for a Skin composed from My mix (lib/skinTheme.ts composeSkin).
  id: SkinSelection;
  group: SkinGroupId;
  // The first entry is the default mode. A single-entry list: the light / dark setting has no effect.
  modes: SkinMode[];
  colors: Partial<Record<SkinMode, SkinColors>>;
  shape: SkinShape;
  fonts: SkinFonts;
  fontScale: number;
  // The theme table row's value; where it applies: title + word (spacingScope 'display', default) or all text ('all').
  letterSpacing: number;
  spacingScope?: 'display' | 'all';
  lineHeight?: number;
  uppercaseTitle?: boolean;
  lowercaseTitle?: boolean;
  uppercaseWord?: boolean;
  // retro95: every font size +4 px (VT323 is small).
  fontSizeOffset?: number;
  // memphis: the title + word size scaled by a multiplier (RubikMonoOne is wide).
  displayScale?: number;
  // plakat: rotation of the word (variant 'word') in degrees.
  wordRotate?: number;
  // Night: rounding of the small square elements (label, field, badge, active tab) on the brutal palette; Night only.
  soft?: { radius: number };
  // Night: the alternative tab icon set + capsule (app/(tabs)/_layout.tsx).
  tabIcons?: 'alt';
  // The six looks (E Rooftop night, H One line, D Sweet, A Kitchen radio, B Race day, C Folk night): their own header, new-word card and tab bar.
  // Everything new hangs on this field; a theme without it looks as before.
  look?: 'night' | 'line' | 'sweet' | 'radio' | 'race' | 'folk';
  // A one-weight font: how a bold part stands out (a bold file of its own, or the accent colour). It goes with the font
  // into a mix.
  boldAs?: 'jost' | 'bitter' | 'barlow' | 'karla' | 'lexend';
};

// The ShipporiMincho TTF is too large (8.6 MB), so Spectral-Light is registered instead
// (zen, ukiyoe); the name lives in one place.
const SERIF_LIGHT = 'Spectral-Light';

const BRUTAL_SHAPE: SkinShape = { borderWidth: 2.5, borderStyle: 'solid', radius: 0, buttonRadius: 0, shadowOffset: 3 };

// The brutalist color set from a sub-palette (today's BASE + PALETTE_FILLS, onA = onB = ON_FILL).
export function brutalSkinColors(id: FillPaletteId): Record<SkinMode, SkinColors> {
  const fills = PALETTE_FILLS[id];
  const make = (mode: SkinMode): SkinColors => ({ ...BASE[mode], a: fills.a, onA: ON_FILL, b: fills.b, onB: ON_FILL });
  return { light: make('light'), dark: make('dark') };
}

const flowers = { flower1: '#E2231A', flower2: '#F28AB2', flower3: '#2B6CB0', flower4: '#2E8B3A', flower5: '#F2B705' };
const nightFlowers = { flower1: '#FF4A3D', flower2: '#FF9CC2', flower3: '#6FAEF0', flower4: '#4FB85C', flower5: '#FFCB2E' };

export const SKINS: Record<SkinId, Skin> = {
  brutal: {
    id: 'brutal',
    group: 'ajanlott',
    modes: ['light', 'dark'],
    colors: brutalSkinColors('brand'),
    shape: BRUTAL_SHAPE,
    fonts: { title: null, word: null, body: null },
    fontScale: 1,
    letterSpacing: 0,
  },
  deco: {
    id: 'deco',
    group: 'ajanlott',
    modes: ['dark', 'light'],
    colors: {
      dark: { bg: '#0E1A2B', paper: '#16243A', ink: '#F3E9D2', mu: '#B9AE94', a: '#C9A44C', onA: '#0E1A2B', b: '#3FA08C' },
      light: { bg: '#F3E9D2', paper: '#FBF6EA', ink: '#0E1A2B', mu: '#6B6250', a: '#8B6D24', onA: '#FBF6EA', b: '#1F5E57' },
    },
    shape: { borderWidth: 1, borderStyle: 'solid', radius: 0, buttonRadius: 0, shadowOffset: 0, borderColor: 'a', doubleFrame: true },
    fonts: { title: 'PoiretOne', word: 'PoiretOne', body: 'JosefinSans' },
    fontScale: 1,
    letterSpacing: 3,
    uppercaseTitle: true,
  },
  loteria: {
    id: 'loteria',
    group: 'kultura',
    modes: ['light', 'dark'],
    colors: {
      light: {
        bg: '#F4E3C1', paper: '#FFFFFF', ink: '#111111', mu: '#5A4320', a: '#C8102E', onA: '#FFFFFF', b: '#0072CE',
        extra: { flag1: '#E4007C', flag2: '#FF8200', flag3: '#00A651', flag4: '#0072CE', flag5: '#FFD100' },
      },
      // The fiesta after dark: the card's cream becomes the ink, the flags glow and bulbs hang between them.
      dark: {
        bg: '#17112B', paper: '#251B42', ink: '#FFEFCF', mu: '#CDB68E', a: '#FF6159', onA: '#17112B', b: '#4DB5FF',
        extra: { flag1: '#FF4FA3', flag2: '#FF9A2E', flag3: '#2FCB74', flag4: '#3FA9F5', flag5: '#FFD83D', bulb: '#FFE9A8' },
      },
    },
    shape: { borderWidth: 3, borderStyle: 'solid', radius: 0, buttonRadius: 0, shadowOffset: 0 },
    fonts: { title: 'AlfaSlabOne', word: 'AlfaSlabOne', body: null },
    fontScale: 1,
    letterSpacing: 0,
    uppercaseWord: true,
  },
  senior: {
    id: 'senior',
    group: 'olvasas',
    modes: ['light', 'dark'],
    colors: {
      light: { bg: '#FFFFFF', paper: '#FFFFFF', ink: '#000000', mu: '#333333', a: '#0B5D1E', onA: '#FFFFFF' },
      dark: { bg: '#000000', paper: '#121212', ink: '#FFFFFF', mu: '#DDDDDD', a: '#1E7B34', onA: '#FFFFFF' },
    },
    shape: { borderWidth: 2, borderStyle: 'solid', radius: 8, buttonRadius: 8, shadowOffset: 0, buttonsStacked: true },
    fonts: { title: 'Atkinson-Bold', word: 'Atkinson-Bold', body: 'Atkinson' },
    fontScale: 1.25,
    letterSpacing: 0,
  },
  konnyu: {
    id: 'konnyu',
    group: 'olvasas',
    modes: ['light', 'dark'],
    colors: {
      light: { bg: '#FBF5E6', paper: '#FFFDF7', ink: '#2B2B2B', mu: '#6B6250', a: '#1F5E9C', onA: '#FFFFFF', b: '#B4541A', border: '#E8DFC8' },
      dark: { bg: '#1E1C18', paper: '#2A2721', ink: '#EDE6D6', mu: '#B5AC98', a: '#7FB2E5', onA: '#1E1C18', b: '#E7A06B' },
    },
    shape: { borderWidth: 1, borderStyle: 'solid', radius: 12, buttonRadius: 10, shadowOffset: 0, borderColor: 'border' },
    fonts: { title: 'Lexend', word: 'Lexend', body: 'Lexend' },
    fontScale: 1,
    letterSpacing: 1.5,
    spacingScope: 'all',
    lineHeight: 1.6,
  },
  retro95: {
    id: 'retro95',
    group: 'hangulat',
    modes: ['light', 'dark'],
    colors: {
      light: {
        bg: '#008383', paper: '#C0C0C0', ink: '#000000', mu: '#000000', a: '#000080', onA: '#FFFFFF',
        extra: { field: '#FFFFFF', bevelLight: '#FFFFFF', bevelDark: '#808080' },
      },
      // Night: charcoal windows on the teal desktop after dark. The navy is unreadable as text on them, so `a` is its
      // light tint and only the title bar stays navy.
      dark: {
        bg: '#002B2B', paper: '#303030', ink: '#E6E6E6', mu: '#BDBDBD', a: '#7FA3E8', onA: '#00003C',
        extra: { field: '#141414', bevelLight: '#8A8A8A', bevelDark: '#0A0A0A', titleBar: '#000080', onTitleBar: '#FFFFFF' },
      },
    },
    shape: { borderWidth: 2, borderStyle: 'solid', radius: 0, buttonRadius: 0, shadowOffset: 0, bevel: true },
    fonts: { title: 'VT323', word: 'VT323', body: 'VT323' },
    fontScale: 1,
    letterSpacing: 0,
    fontSizeOffset: 4,
  },
  y2k: {
    id: 'y2k',
    group: 'hangulat',
    modes: ['light', 'dark'],
    colors: {
      light: {
        bg: '#E9E3FF', paper: '#FFFFFF', ink: '#111111', mu: '#4A4560', a: '#111111', onA: '#B8FF5C', b: '#B8FF5C',
        extra: { sticker: '#FF9BD2' },
      },
      // Night: deep violet; lime stays where it is by day, the sticker's pink replaces the black fill.
      dark: {
        bg: '#150F2E', paper: '#241B47', ink: '#F4F0FF', mu: '#B8AEDD', a: '#FF9BD2', onA: '#111111', b: '#B8FF5C', onB: '#111111',
        extra: { sticker: '#FF9BD2', star: '#B8FF5C' },
      },
    },
    shape: { borderWidth: 2, borderStyle: 'solid', radius: 22, buttonRadius: 999, shadowOffset: 0 },
    fonts: { title: 'Syne-ExtraBold', word: 'Syne-ExtraBold', body: null },
    fontScale: 1,
    letterSpacing: 0,
  },
  kawaii: {
    id: 'kawaii',
    group: 'hangulat',
    modes: ['light', 'dark'],
    colors: {
      light: {
        bg: '#FFF1EC', paper: '#FFFFFF', ink: '#5A3E4B', mu: '#81606C', a: '#BFF0DC', onA: '#1E5E46', b: '#E5DBFF', onB: '#4B3A80',
        border: '#FFD1C1', extra: { icon: '#FF8FA3', tintText: '#1C7852' },
      },
      // Bedtime: a plum room, the same mint and lavender pastels, a dusty pink frame; the face sleeps (components/skins/kawaii.tsx).
      dark: {
        bg: '#2B1D31', paper: '#3A2943', ink: '#FFEAE4', mu: '#D6B4C6', a: '#BFF0DC', onA: '#1B523D', b: '#D3C4FF', onB: '#3B2B6E',
        border: '#7A5470', extra: { icon: '#FF9DB0' },
      },
    },
    shape: { borderWidth: 2, borderStyle: 'solid', radius: 24, buttonRadius: 999, shadowOffset: 0, borderColor: 'border' },
    fonts: { title: 'Fredoka-Medium', word: 'Fredoka-Medium', body: 'Fredoka-Medium' },
    fontScale: 1,
    letterSpacing: 0,
  },
  gamer: {
    id: 'gamer',
    group: 'hangulat',
    modes: ['dark'],
    colors: {
      dark: { bg: '#0B0F14', paper: '#121922', ink: '#E6EDF3', mu: '#8B98A5', a: '#A3FF12', onA: '#0B0F14', b: '#B26BFF' },
    },
    shape: { borderWidth: 1, borderStyle: 'solid', radius: 0, buttonRadius: 0, shadowOffset: 0, borderColor: 'a' },
    fonts: { title: 'Orbitron-Bold', word: 'Orbitron-Bold', body: null },
    fontScale: 1,
    letterSpacing: 0,
    uppercaseTitle: true,
  },
  // Night: navy and soft pink (FB721, the PC look), cyan second accent; extra = the progress bar and the semantic colors.
  night: {
    id: 'night',
    group: 'looks',
    modes: ['dark'],
    colors: {
      dark: {
        bg: '#0F172A', paper: '#1E293B', ink: '#FFFFFF', mu: '#CBD5E1', a: '#F472B6', onA: '#1F0A16', b: '#22D3EE', border: '#334155',
        extra: {
          progressTrack: '#334155', progressFill: '#F472B6', progressFill2: '#22D3EE', success: '#34D399', danger: '#F87171', warning: '#FBBF24',
          statusBar: '#0F172A', tabBar: '#172033', feedbackPaper: '#273449',
          // the changed stem and the ending of a verb form (components/grammar/VerbChipsTable.tsx); other skins use the verb palette
          formStem: '#F2C99A', formEnding: '#C4B5F4',
        },
      },
    },
    shape: { borderWidth: 1, borderStyle: 'solid', radius: 16, buttonRadius: 14, shadowOffset: 0, borderColor: 'border', barHeight: 6, barRadius: 3 },
    fonts: { title: null, word: null, body: null },
    fontScale: 1,
    letterSpacing: 0,
    soft: { radius: 12 },
    tabIcons: 'alt',
    look: 'night',
  },
  // One line (look H): white, near-black buttons, one red line (the picture, the active tab, the progress).
  // The mockup red #E0402A is 4.25 under white text, so it is darkened to #D73D28.
  // Dark: the same red line on pure black. The pictures are drawn in that red, and on any lighter ground it falls under 4.5.
  vonal: {
    id: 'vonal',
    group: 'looks',
    modes: ['light', 'dark'],
    colors: {
      light: {
        bg: '#FFFFFF', paper: '#FFFFFF', ink: '#15171C', mu: '#5B6069', a: '#15171C', onA: '#FFFFFF', b: '#D73D28', onB: '#FFFFFF', border: '#E6E7EA',
        extra: { progressTrack: '#E6E7EA', progressFill: '#D73D28', wrong: '#D73D28', statusBar: '#FFFFFF', tabBar: '#FFFFFF', feedbackPaper: '#F4F5F7', plainBlank: '1', artBg: '#EDE4D3' },
      },
      dark: {
        bg: '#000000', paper: '#000000', ink: '#F2F3F5', mu: '#A3A8B1', a: '#F2F3F5', onA: '#15171C', b: '#D73D28', onB: '#FFFFFF', border: '#2B2E35',
        extra: { progressTrack: '#2B2E35', progressFill: '#D73D28', wrong: '#D73D28', statusBar: '#000000', tabBar: '#000000', feedbackPaper: '#15171C', plainBlank: '1', artBg: '#6B6355' },
      },
    },
    shape: { borderWidth: 1, borderStyle: 'solid', radius: 16, buttonRadius: 999, shadowOffset: 0, borderColor: 'border', barHeight: 4, barRadius: 0 },
    fonts: { title: 'Jost', word: 'Jost', body: 'Jost' },
    fontScale: 1,
    letterSpacing: 0,
    soft: { radius: 16 },
    tabIcons: 'alt',
    look: 'line',
    boldAs: 'jost',
  },
  // Sweet (look D): pink ground, white cards, raspberry buttons. The frames are the pink of the ground: unseen there,
  // seen on a white card. barEdge (also Kitchen radio): the edge of an empty progress bar, seen on both.
  edes: {
    id: 'edes',
    group: 'looks',
    modes: ['light', 'dark'],
    colors: {
      light: {
        bg: '#FFD3E4', paper: '#FFFFFF', ink: '#5A1238', mu: '#8A3F66', a: '#B5135B', onA: '#FFFFFF', b: '#FF8DB8', onB: '#5A1238', c: '#E3D0FF', border: '#FFD3E4',
        extra: { progressTrack: '#FFFFFF', progressFill: '#FF8DB8', wrong: '#B5135B', statusBar: '#FFD3E4', tabBar: '#FFFFFF', feedbackPaper: '#FFF0F6', plainBlank: '1', barEdge: '#FF9CC4', artBg: '#E6DAFA' },
      },
      // Night: berry dark ground, plum cards, the light mode's pink on the buttons. artBg stays a mid lilac: the word
      // pictures have dark plum lines and white parts, both must show.
      dark: {
        bg: '#2A0E20', paper: '#3F1932', ink: '#FFE3EF', mu: '#DDA6C2', a: '#FF8DB8', onA: '#3A0A24', b: '#C2185F', onB: '#FFFFFF', c: '#5B3F87', border: '#64304F',
        extra: { progressTrack: '#200A18', progressFill: '#FF8DB8', wrong: '#FF8DB8', danger: '#FF8A80', statusBar: '#2A0E20', tabBar: '#3F1932', feedbackPaper: '#4D2240', plainBlank: '1', barEdge: '#A34F7C', artBg: '#A48DCB' },
      },
    },
    shape: { borderWidth: 1, borderStyle: 'solid', radius: 24, buttonRadius: 999, shadowOffset: 0, borderColor: 'border', barHeight: 14, barRadius: 7 },
    fonts: { title: 'Lexend-SemiBold', word: 'Pacifico', body: 'Lexend' },
    fontScale: 1,
    letterSpacing: 0,
    soft: { radius: 16 },
    tabIcons: 'alt',
    look: 'sweet',
    boldAs: 'lexend',
  },
  // Kitchen radio (look A): sage ground, white cards with a green frame, a green tab bar, yellow for the active tab,
  // red for "New word". Bitter on the whole screen.
  radio: {
    id: 'radio',
    group: 'looks',
    modes: ['light', 'dark'],
    colors: {
      light: {
        bg: '#DCE8E1', paper: '#FFFFFF', ink: '#17332C', mu: '#3F5C54', a: '#1F5A4A', onA: '#FFFFFF', b: '#F2C14E', onB: '#17332C', c: '#A83A2C', border: '#1F5A4A',
        extra: { progressTrack: '#FFFFFF', progressFill: '#1F5A4A', wrong: '#A83A2C', statusBar: '#DCE8E1', tabBar: '#1F5A4A', feedbackPaper: '#EEF4F1', plainBlank: '1', barEdge: '#1F5A4A', artBg: '#EADBB8' },
      },
      // The kitchen at night: a dark green room, cream text, the lamp-lit ochre wall behind the word pictures. `a` is light here
      // (text and fill alike), so the green bar has its own text colour: onTabBar.
      dark: {
        bg: '#10211C', paper: '#1A332B', ink: '#F3EBD6', mu: '#A9C0B5', a: '#7CC7A6', onA: '#0E211B', b: '#F2C14E', onB: '#17332C', c: '#F08A78', border: '#4C8F79',
        extra: {
          progressTrack: '#10211C', progressFill: '#7CC7A6', wrong: '#F08A78', success: '#5FD39A', danger: '#F08A78', warning: '#F2C14E',
          statusBar: '#10211C', tabBar: '#1A4A3D', onTabBar: '#F3EBD6', feedbackPaper: '#234238', plainBlank: '1', barEdge: '#4C8F79', artBg: '#C2A66E',
        },
      },
    },
    shape: { borderWidth: 2, borderStyle: 'solid', radius: 12, buttonRadius: 12, shadowOffset: 0, borderColor: 'border', barHeight: 12, barRadius: 6 },
    fonts: { title: 'Bitter-Bold', word: 'Bitter-Bold', body: 'Bitter' },
    fontScale: 1,
    letterSpacing: 0,
    soft: { radius: 12 },
    tabIcons: 'alt',
    look: 'radio',
    boldAs: 'bitter',
  },
  // Race day (look B): steel ground, black bar and word panel, orange for the main button, slanted buttons, Barlow
  // Condensed italic on the whole screen. Orange does not read as text on white or steel: there the ink is used.
  verseny: {
    id: 'verseny',
    group: 'looks',
    modes: ['light', 'dark'],
    colors: {
      light: {
        bg: '#C9CED6', paper: '#FFFFFF', ink: '#0E1116', mu: '#454C57', a: '#FF5A1F', onA: '#0E1116', b: '#0E1116', onB: '#FFFFFF', border: '#0E1116',
        extra: {
          progressTrack: '#FFFFFF', progressFill: '#FF5A1F', wrong: '#A02A08', danger: '#F0443A', statusBar: '#C9CED6', tabBar: '#0E1116', onTabBar: '#C9CED6', feedbackPaper: '#EEF0F3',
          plainBlank: '1', barEdge: '#0E1116', panel: '#0E1116', onPanel: '#FFFFFF', panelMu: '#C9CED6',
        },
      },
      // The night race: the track in the dark, the same orange.
      dark: {
        bg: '#14181F', paper: '#1F252E', ink: '#F4F6F9', mu: '#A9B1BD', a: '#FF5A1F', onA: '#0E1116', b: '#C9CED6', onB: '#0E1116', border: '#6E7888',
        extra: {
          progressTrack: '#0B0E13', progressFill: '#FF5A1F', wrong: '#FF8A5C', success: '#4ADE80', danger: '#FF8A7A', warning: '#FBBF24', statusBar: '#14181F', tabBar: '#07090C', onTabBar: '#C9CED6',
          feedbackPaper: '#333B48', plainBlank: '1', barEdge: '#6E7888', panel: '#262D38', onPanel: '#FFFFFF', panelMu: '#C9CED6',
        },
      },
    },
    shape: { borderWidth: 2, borderStyle: 'solid', radius: 0, buttonRadius: 0, shadowOffset: 0, borderColor: 'border', barHeight: 14, barRadius: 0, slant: 12 },
    fonts: { title: 'BarlowCondensed-ExtraBold', word: 'BarlowCondensed-ExtraBold', body: 'BarlowCondensed' },
    // a condensed font looks smaller than the others at the same size; displayScale takes it back on the large title and word
    fontScale: 1.12,
    displayScale: 0.9,
    letterSpacing: 0,
    soft: { radius: 2 },
    tabIcons: 'alt',
    look: 'race',
    boldAs: 'barlow',
  },
  nepi: FOLK_NIGHT,
  botanikus: {
    id: 'botanikus',
    group: 'hangulat',
    modes: ['light', 'dark'],
    colors: {
      light: { bg: '#EEF2E6', paper: '#F8FAF3', ink: '#2F3E2E', mu: '#5D6B56', a: '#5C7B51', onA: '#F8FAF3', b: '#A9BF9A', border: '#C9D6BC' },
      dark: { bg: '#18211A', paper: '#212C23', ink: '#E4EBDA', mu: '#A9B7A0', a: '#8DB07F', onA: '#18211A', b: '#55704B' },
    },
    shape: { borderWidth: 1, borderStyle: 'solid', radius: 6, buttonRadius: 20, shadowOffset: 0, borderColor: 'border' },
    fonts: { title: 'Cormorant-MediumItalic', word: 'Cormorant-MediumItalic', body: null },
    fontScale: 1,
    letterSpacing: 0,
  },
  zen: {
    id: 'zen',
    group: 'hangulat',
    modes: ['light', 'dark'],
    colors: {
      light: { bg: '#FAFAF7', paper: '#FAFAF7', ink: '#1A1A1A', mu: '#666661', a: '#1A1A1A', onA: '#FAFAF7', extra: { dot: '#D2462F' } },
      dark: { bg: '#121212', paper: '#121212', ink: '#EDEDE8', mu: '#9A9A95', a: '#EDEDE8', onA: '#121212', extra: { dot: '#E0583F' } },
    },
    shape: { borderWidth: 0, borderStyle: 'solid', radius: 0, buttonRadius: 0, shadowOffset: 0 },
    fonts: { title: SERIF_LIGHT, word: SERIF_LIGHT, body: SERIF_LIGHT },
    fontScale: 1,
    letterSpacing: 0,
  },
  diszlexia: {
    id: 'diszlexia',
    group: 'olvasas',
    modes: ['light', 'dark'],
    colors: {
      light: {
        bg: '#FDF6E3', paper: '#FFFDF5', ink: '#222222', mu: '#6B6250', a: '#2E5E8C', onA: '#FFFFFF', b: '#EAE2CC',
        border: '#E6DCC3', extra: { band: '#FFF2B0' },
      },
      dark: { bg: '#1E1C18', paper: '#2A2721', ink: '#EDE6D6', mu: '#B5AC98', a: '#7FB2E5', onA: '#1E1C18', extra: { band: '#4A4128' } },
    },
    shape: { borderWidth: 1, borderStyle: 'solid', radius: 12, buttonRadius: 10, shadowOffset: 0, borderColor: 'border' },
    fonts: { title: 'OpenDyslexic', word: 'OpenDyslexic', body: 'OpenDyslexic' },
    fontScale: 1,
    letterSpacing: 0,
    lineHeight: 1.8,
  },
  szocreal: {
    id: 'szocreal',
    group: 'ajanlott',
    modes: ['light', 'dark'],
    colors: {
      light: { bg: '#E8D9B5', paper: '#F5E9C8', ink: '#3B2A1A', mu: '#6E5A40', a: '#A4161A', onA: '#F5E9C8', b: '#C98B2B' },
      dark: { bg: '#1B1210', paper: '#2A1C17', ink: '#F5E9C8', mu: '#C2AE88', a: '#BF2A22', onA: '#F5E9C8', b: '#E0A33A' },
    },
    shape: { borderWidth: 4, borderStyle: 'solid', radius: 0, buttonRadius: 0, shadowOffset: 0, doubleFrame: true },
    fonts: { title: 'Playfair-Black', word: 'Playfair-Black', body: null },
    fontScale: 1,
    letterSpacing: 2,
    uppercaseTitle: true,
  },
  plakat: {
    id: 'plakat',
    group: 'muveszet',
    modes: ['light', 'dark'],
    colors: {
      light: { bg: '#F2E8D5', paper: '#F2E8D5', ink: '#111111', mu: '#3A3A3A', a: '#CC241C', onA: '#F2E8D5', b: '#111111' },
      // The same poster printed on black: cream ink (and disc), the red is brighter so it reads on black too.
      // The background band is a deeper red: cream text can run over it.
      dark: {
        bg: '#141210', paper: '#141210', ink: '#F2E8D5', mu: '#C4B9A3', a: '#EE4A38', onA: '#141210', b: '#F2E8D5',
        extra: { stripe: '#8C1B15' },
      },
    },
    shape: { borderWidth: 2, borderStyle: 'solid', radius: 0, buttonRadius: 0, shadowOffset: 0 },
    fonts: { title: 'RussoOne', word: 'Oswald-Bold', body: null },
    fontScale: 1,
    letterSpacing: 0,
    uppercaseWord: true,
    wordRotate: -6,
  },
  csillampony: {
    id: 'csillampony',
    group: 'ajanlott',
    modes: ['light', 'dark'],
    colors: {
      light: {
        bg: '#FFE6F7', paper: '#FFFFFF', ink: '#6B2D7B', mu: '#875795', a: '#E3008C', onA: '#FFFFFF', b: '#E3D4FF', onB: '#5B3A8C',
        border: '#F3B7E6',
      },
      dark: {
        bg: '#1E1035', paper: '#2D1A4C', ink: '#FFE3F6', mu: '#CDB0E3', a: '#FF7AC8', onA: '#2A0A2E', b: '#4B3480', onB: '#EADCFF',
        border: '#76489C',
      },
    },
    shape: { borderWidth: 2, borderStyle: 'solid', radius: 24, buttonRadius: 999, shadowOffset: 0, borderColor: 'border' },
    fonts: { title: 'Pacifico', word: 'Fredoka-Medium', body: 'Fredoka-Medium' },
    fontScale: 1,
    letterSpacing: 0,
  },
  bauhaus: {
    id: 'bauhaus',
    group: 'muveszet',
    modes: ['light', 'dark'],
    colors: {
      light: { bg: '#F1EDE4', paper: '#FFFFFF', ink: '#111111', mu: '#444444', a: '#E32D1D', onA: '#FFFFFF', b: '#1E4E9C', c: '#F2C12E' },
      dark: { bg: '#141311', paper: '#23211D', ink: '#F1EDE4', mu: '#B9B3A6', a: '#F2503B', onA: '#141311', b: '#5C8FE6', onB: '#141311', c: '#F2C12E' },
    },
    shape: { borderWidth: 0, borderStyle: 'solid', radius: 0, buttonRadius: 0, shadowOffset: 0 },
    fonts: { title: 'Jost-Bold', word: 'Jost-Bold', body: 'Jost' },
    fontScale: 1,
    letterSpacing: 0,
    lowercaseTitle: true,
  },
  popart: {
    id: 'popart',
    group: 'muveszet',
    modes: ['light', 'dark'],
    colors: {
      light: { bg: '#FFE14D', paper: '#FFFFFF', ink: '#111111', mu: '#333333', a: '#E42B1B', onA: '#FFFFFF' },
      // Night comic page: ink-blue ground, black bubbles, the light page's yellow as the line and the letters.
      dark: { bg: '#15205E', paper: '#090C22', ink: '#FFEC8A', mu: '#C3C8E8', a: '#FF5240', onA: '#111111' },
    },
    shape: { borderWidth: 3, borderStyle: 'solid', radius: 40, buttonRadius: 0, shadowOffset: 0 },
    fonts: { title: 'Bangers', word: 'Bangers', body: null },
    fontScale: 1,
    letterSpacing: 0,
  },
  // Night: a deep peacock green room, the frame and the buttons in lit verdigris, brighter gold and terracotta flowers.
  szecesszio: {
    id: 'szecesszio',
    group: 'muveszet',
    modes: ['light', 'dark'],
    colors: {
      light: { bg: '#F3EAD3', paper: '#FBF5E6', ink: '#1F3D3A', mu: '#4F6461', a: '#1F6F68', onA: '#F3EAD3', b: '#C8A24A', c: '#B5523B' },
      dark: { bg: '#0D1F1E', paper: '#16302E', ink: '#F3EAD3', mu: '#B3BFB2', a: '#6DB8AC', onA: '#0D1F1E', b: '#D9B45C', c: '#DB7457' },
    },
    shape: {
      borderWidth: 2, borderStyle: 'solid', radius: [70, 70, 8, 8], buttonRadius: [14, 14, 4, 4], shadowOffset: 0,
      borderColor: 'a', doubleFrame: true,
    },
    fonts: { title: 'CinzelDecorative-Bold', word: 'Marcellus', body: 'Marcellus' },
    fontScale: 1,
    letterSpacing: 0,
  },
  kalocsai: {
    id: 'kalocsai',
    group: 'kultura',
    modes: ['light', 'dark'],
    colors: {
      light: { bg: '#FFFFFF', paper: '#FFFFFF', ink: '#1A1A1A', mu: '#555555', a: '#E2231A', onA: '#FFFFFF', b: '#2B6CB0', extra: flowers },
      // Night: the same embroidery on black cloth, the thread colors lifted so they stay vivid on it.
      dark: { bg: '#120F12', paper: '#1E191D', ink: '#FFF6EA', mu: '#C6BAB6', a: '#FF4A3D', onA: '#1A0A0A', b: '#6FAEF0', extra: nightFlowers },
    },
    shape: {
      borderWidth: 2, borderStyle: 'dashed', radius: 10, buttonRadius: 10, shadowOffset: 0, borderColor: 'a', secondaryBorderColor: 'b',
    },
    fonts: { title: 'YesevaOne', word: 'YesevaOne', body: null },
    fontScale: 1,
    letterSpacing: 0,
  },
  memphis: {
    id: 'memphis',
    group: 'muveszet',
    modes: ['light', 'dark'],
    colors: {
      light: {
        bg: '#FFFFFF', paper: '#FFD23F', ink: '#111111', mu: '#333333', a: '#6C5CE7', onA: '#FFFFFF', b: '#FF5C8A', c: '#00B8A9',
        extra: { yellow: '#FFD23F' },
      },
      // At night the yellow and the purple swap places: purple card, yellow button. The background circle and triangle
      // are deep, because light text can scroll over them.
      dark: {
        bg: '#14101F', paper: '#2E2459', ink: '#FFF8E7', mu: '#CDC4E6', a: '#FFD23F', onA: '#14101F', b: '#FF5C8A', c: '#00B8A9',
        extra: { circle: '#4A3A8F', triangle: '#005F57' },
      },
    },
    shape: { borderWidth: 2, borderStyle: 'solid', radius: 0, buttonRadius: 999, shadowOffset: 6, shadowColor: 'b' },
    fonts: { title: 'RubikMonoOne', word: 'RubikMonoOne', body: null },
    fontScale: 1,
    letterSpacing: 0,
    displayScale: 0.8,
  },
  kodex: {
    id: 'kodex',
    group: 'muveszet',
    modes: ['light', 'dark'],
    colors: {
      light: { bg: '#EAD9B0', paper: '#F4E8C8', ink: '#2B1D0E', mu: '#5C4630', a: '#7A1F1F', onA: '#F4E8C8', b: '#D4AF37', border: '#8B6B3A' },
      // Night: a leather binding by candlelight, cream letters, rubric red and gold.
      dark: { bg: '#1B130B', paper: '#2A1E12', ink: '#F0E2BF', mu: '#BFAA82', a: '#E66A4E', onA: '#1B130B', b: '#D4AF37', border: '#9A7840' },
    },
    shape: { borderWidth: 1, borderStyle: 'solid', radius: 0, buttonRadius: 0, shadowOffset: 0, borderColor: 'border', doubleFrame: true },
    fonts: { title: 'UnifrakturMaguntia', word: 'IMFellEnglish', body: 'IMFellEnglish' },
    fontScale: 1,
    letterSpacing: 0,
  },
  graffiti: {
    id: 'graffiti',
    group: 'muveszet',
    modes: ['dark'],
    colors: {
      dark: { bg: '#1C1C1C', paper: '#1C1C1C', ink: '#FFFFFF', mu: '#CCCCCC', a: '#FF3EA5', onA: '#111111', b: '#FFE600', c: '#7CFF4F' },
    },
    shape: { borderWidth: 3, borderStyle: 'solid', radius: 6, buttonRadius: 6, shadowOffset: 0, borderColor: 'a' },
    fonts: { title: 'RubikSprayPaint', word: 'PermanentMarker', body: null },
    fontScale: 1,
    letterSpacing: 0,
  },
  ukiyoe: {
    id: 'ukiyoe',
    group: 'ajanlott',
    modes: ['light', 'dark'],
    colors: {
      light: { bg: '#EFE6D2', paper: '#F7F0DF', ink: '#1F2A44', mu: '#4A5368', a: '#1F3A5F', onA: '#EFE6D2', extra: { seal: '#C0392B', wave: '#1F3A5F' } },
      dark: { bg: '#0F1626', paper: '#172036', ink: '#EFE6D2', mu: '#B3AC9A', a: '#D9C9A3', onA: '#0F1626', extra: { seal: '#D2462F', wave: '#2B4A75' } },
    },
    shape: { borderWidth: 1, borderStyle: 'solid', radius: 0, buttonRadius: 0, shadowOffset: 0 },
    fonts: { title: SERIF_LIGHT, word: SERIF_LIGHT, body: SERIF_LIGHT },
    fontScale: 1,
    letterSpacing: 0,
  },
  // Today's Colors.light / Colors.dark values (constants/Colors.ts gives the same
  // under the 'light' / 'dark' keys; skins.test.ts checks they match). Shape: today's
  // BrutalBox values, because the Brutal components would draw these under classic too.
  classic: {
    id: 'classic',
    group: 'hangulat',
    modes: ['light', 'dark'],
    colors: {
      light: { bg: '#F8FAFC', paper: '#FFFFFF', ink: '#1E293B', mu: '#5C6B80', a: '#2563EB', onA: '#FFFFFF', b: '#EC4899' },
      dark: { bg: '#0F172A', paper: '#1E293B', ink: '#F1F5F9', mu: '#94A3B8', a: '#3B82F6', onA: '#0F172A', b: '#EC4899' },
    },
    shape: BRUTAL_SHAPE,
    fonts: { title: null, word: null, body: null },
    fontScale: 1,
    letterSpacing: 0,
  },
};

export const SKIN_IDS = Object.keys(SKINS) as SkinId[];

// Order in Settings (groups).
export const SKIN_GROUPS: { id: SkinGroupId; skins: SkinId[] }[] = [
  { id: 'looks', skins: ['night', 'vonal', 'edes', 'radio', 'verseny', 'nepi'] },
  { id: 'ajanlott', skins: ['brutal', 'deco', 'szocreal', 'csillampony', 'ukiyoe'] },
  { id: 'muveszet', skins: ['plakat', 'bauhaus', 'popart', 'szecesszio', 'memphis', 'kodex', 'graffiti'] },
  { id: 'kultura', skins: ['loteria', 'kalocsai'] },
  { id: 'hangulat', skins: ['retro95', 'y2k', 'kawaii', 'gamer', 'botanikus', 'zen', 'classic'] },
  { id: 'olvasas', skins: ['senior', 'konnyu', 'diszlexia'] },
];

// The first-start picker: the six looks (the older themes are in Settings).
export const ONBOARDING_SKINS: SkinId[] = ['night', 'vonal', 'edes', 'radio', 'verseny', 'nepi'];

// The fallback of a user who never chose a theme (and existed before the looks).
export const DEFAULT_SKIN: SkinId = 'brutal';

// What a brand-new user sees from the first start screen on.
export const START_SKIN: SkinId = 'night';

// The selection: a theme or "My mix".
export type SkinSelection = SkinId | 'mix';

// My mix: color + font + shape + decor separately. The color can be a theme or a Neo-brutal sub-palette.
export type SkinMix = { colors: SkinId | GrammarPaletteId; font: SkinId; shape: SkinId; decor: SkinId | 'none' };

export const DEFAULT_SKIN_MIX: SkinMix = { colors: 'brutal', font: 'brutal', shape: 'brutal', decor: 'none' };

export function isSkinId(v: unknown): v is SkinId {
  return typeof v === 'string' && Object.prototype.hasOwnProperty.call(SKINS, v);
}

export function isSkinSelection(v: unknown): v is SkinSelection {
  return v === 'mix' || isSkinId(v);
}

const PALETTE_IDS: string[] = [...(Object.keys(PALETTE_FILLS) as FillPaletteId[]), 'classic'];

export function isSkinMix(v: unknown): v is SkinMix {
  if (!v || typeof v !== 'object') return false;
  const m = v as Record<string, unknown>;
  return (
    (isSkinId(m.colors) || (typeof m.colors === 'string' && PALETTE_IDS.includes(m.colors))) &&
    isSkinId(m.font) &&
    isSkinId(m.shape) &&
    (m.decor === 'none' || isSkinId(m.decor))
  );
}

// The mix stored as JSON in the db; an invalid / missing value = null.
export function parseSkinMix(raw: unknown): SkinMix | null {
  try {
    const v = typeof raw === 'string' ? JSON.parse(raw) : null;
    return isSkinMix(v) ? v : null;
  } catch {
    return null;
  }
}

// Legacy user (skin NULL): the saved palette decides (classic → classic, everything else → brutal).
export function legacySkinFor(palette: GrammarPaletteId): SkinId {
  return palette === 'classic' ? 'classic' : 'brutal';
}

export function skinColorsFor(skin: Skin, mode: SkinMode): SkinColors {
  return (skin.colors[mode] ?? skin.colors[skin.modes[0]]) as SkinColors;
}

// Mode resolution: for a single-mode theme the setting has no effect; for a two-mode one, today's Auto / Light / Dark.
export function resolveMode(modes: SkinMode[], override: SkinMode | 'system', system: SkinMode): SkinMode {
  if (modes.length === 1) return modes[0];
  const wanted = override === 'system' ? system : override;
  return modes.includes(wanted) ? wanted : modes[0];
}

function channel(v: number): number {
  const s = v / 255;
  return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
}

function luminance(hex: string): number {
  const n = parseInt(hex.slice(1), 16);
  return 0.2126 * channel((n >> 16) & 255) + 0.7152 * channel((n >> 8) & 255) + 0.0722 * channel(n & 255);
}

// WCAG contrast ratio (#RRGGBB).
export function contrastRatio(fg: string, bg: string): number {
  const l1 = luminance(fg);
  const l2 = luminance(bg);
  return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
}

// The text color on a fill, when the theme gives no explicit onB / onC: the better-contrast one among the candidates.
export function bestOn(fill: string, candidates: string[]): string {
  return candidates.reduce((best, c) => (contrastRatio(c, fill) > contrastRatio(best, fill) ? c : best));
}

// the WCAG threshold for a KText text. 3 for large text (>= 24 px, or >= 18.66 px and
// bold), otherwise 4.5. Following KText's rules: the size is scaled by fontScale / displayScale (title
// and word) / fontSizeOffset, and with a custom font (skin.fonts[variant]) the fontWeight
// is dropped, so there is no bold there.
export function textContrastMin(
  skin: Pick<Skin, 'fonts' | 'fontScale' | 'displayScale' | 'fontSizeOffset'>,
  variant: 'title' | 'word' | 'body',
  size: number,
  bold: boolean,
): number {
  const px = size * skin.fontScale * (variant === 'body' ? 1 : skin.displayScale ?? 1) + (skin.fontSizeOffset ?? 0);
  return px >= 24 || (px >= 18.66 && bold && !skin.fonts[variant]) ? 3 : 4.5;
}

const HEX6 = /^#[0-9a-f]{6}$/i;

// a readable color on a background. If `fg` passes the threshold on `bg` (default WCAG AA
// 4.5, for a symbol / large text 3), it stays unchanged (today's look does not change); otherwise, within the same
// shade, it is mixed toward black / white, moving away from bg, by the smallest change that passes.
// The same for fills: `legibleOn(fill, '#FFFFFF')` = a fill that can carry white text.
export function legibleOn(fg: string, bg: string, min = 4.5): string {
  if (!HEX6.test(fg) || !HEX6.test(bg) || contrastRatio(fg, bg) >= min) return fg;
  const rgb = (h: string) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
  const [r, g, b] = rgb(fg);
  const targets = luminance(bg) > luminance(fg) ? [0, 255] : [255, 0];
  for (const t of targets) {
    for (let step = 1; step <= 50; step++) {
      const k = step / 50;
      const hex = `#${[r, g, b].map((v) => Math.round(v + (t - v) * k).toString(16).padStart(2, '0')).join('')}`.toUpperCase();
      if (contrastRatio(hex, bg) >= min) return hex;
    }
  }
  return fg;
}
