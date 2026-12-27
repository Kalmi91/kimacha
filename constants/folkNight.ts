import type { Skin } from './Skins';

// Folk night (look C): dark green ground, embroidered flowers, cream for the main button and the text, yellow for the
// speakers and the active tab, red for the progress. A night look by design, so it has no light mode. The flower red
// is 4.1 on the ground: as text it is the lighter `wrong`.
export const FOLK_NIGHT: Skin = {
  id: 'nepi',
  group: 'looks',
  modes: ['dark'],
  colors: {
    dark: {
      bg: '#0C2B26', paper: '#123A33', ink: '#FFF3E0', mu: '#BFD6CC', a: '#FFF3E0', onA: '#0C2B26', b: '#F6B93B', onB: '#0C2B26', c: '#FF9DB0', border: '#4C8F7C',
      extra: {
        progressTrack: '#1F4A42', progressFill: '#E8384F', wrong: '#FF9DB0', success: '#7CC8A0', danger: '#FF9DB0', warning: '#F6B93B',
        statusBar: '#0C2B26', tabBar: '#081F1B', onTabBar: '#BFD6CC', feedbackPaper: '#1B4A41', plainBlank: '1', barEdge: '#4C8F7C',
      },
    },
  },
  shape: { borderWidth: 1.5, borderStyle: 'solid', radius: 22, buttonRadius: 999, shadowOffset: 0, borderColor: 'border', barHeight: 10, barRadius: 5 },
  fonts: { title: 'YesevaOne', word: 'YesevaOne', body: 'Karla' },
  fontScale: 1,
  letterSpacing: 0,
  soft: { radius: 16 },
  tabIcons: 'alt',
  look: 'folk',
  boldAs: 'karla',
};
