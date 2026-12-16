// The colours of the four flags drawn in the A2 lessons (components/grammar/Flag.tsx): fixed, a flag does not follow the theme.
export const FLAG_STRIPES = {
  es: { colors: ['#C60B1E', '#FFC400', '#C60B1E'], parts: [1, 2, 1], vertical: false },
  co: { colors: ['#FCD116', '#003893', '#CE1126'], parts: [2, 1, 1], vertical: false },
  mx: { colors: ['#006847', '#FFFFFF', '#CE1126'], parts: [1, 1, 1], vertical: true },
  ar: { colors: ['#74ACDF', '#FFFFFF', '#74ACDF'], parts: [1, 1, 1], vertical: false },
} as const;

/** The small dot in the middle of the Mexican and Argentine flags. */
export const FLAG_DOT = { mx: '#8C5A2B', ar: '#F6B40E' } as const;
export const FLAG_EDGE = '#00000066';
