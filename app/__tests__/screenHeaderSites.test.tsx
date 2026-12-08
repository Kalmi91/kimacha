// The header row of every back-arrow screen is pinned here before the rows move into one shared
// component: the flattened style of the row, of the button, of the glyph and of the title, the
// title text, the button's label and role, one press = one back call, the right spacer's width.
// The expectations are measured on the code before the refactor and must not change with it.

const mockBack = jest.fn();
jest.mock('expo-router', () => ({
  useRouter: () => ({ push: jest.fn(), navigate: jest.fn(), back: mockBack, replace: jest.fn() }),
  useFocusEffect: (cb: () => void) => {
    const { useEffect } = require('react');
    useEffect(cb, []);
  },
  Redirect: () => null,
}));
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, left: 0, right: 0, bottom: 0 }),
}));
jest.mock('@/lib/speech', () => ({
  ...require('@/test-utils/mocks').speechMock(), loadVoices: jest.fn(async () => []), hasVoiceFor: () => true,
}));
jest.mock('expo-file-system', () => ({ File: jest.fn(), Paths: { cache: '' } }));
jest.mock('expo-sharing', () => ({}));
jest.mock('expo-document-picker', () => ({}));

import { StyleSheet } from 'react-native';
import { fireEvent, render } from '@testing-library/react-native';
import type { ReactTestInstance } from 'react-test-renderer';

import { getDb } from '@/lib/database';
import { setLanguage } from '@/lib/i18n';
import { ThemeProvider } from '@/lib/ThemeContext';
import { validateMistakesPayload } from '@/lib/mistakes/format';
import sample from '@/lib/mistakes/__fixtures__/sample.json';
import { makeFlush } from '@/test-utils/flush';
import CreditsScreen from '../credits';
import ThemesScreen from '../themes';
import ThemeMixScreen from '../theme-mix';
import BiologyScreen from '../biology';
import MistakesReportScreen from '../mistakes/index';
import MistakesDeckScreen from '../mistakes/deck';
import LearningSettingsScreen from '../settings-learning';

jest.setTimeout(30000);
const flush = makeFlush(8);

const flat = (node: ReactTestInstance) => StyleSheet.flatten(node.props.style);

type Site = { name: string; screen: () => React.JSX.Element; label: 'Back' | 'Close'; glyph: '←' | '✕'; title: string; testID: string };

const SITES: Site[] = [
  { name: 'credits', screen: () => <CreditsScreen />, label: 'Back', glyph: '←', title: 'Credits', testID: 'credits-back' },
  { name: 'themes', screen: () => <ThemesScreen />, label: 'Back', glyph: '←', title: 'Themes', testID: 'themes-back' },
  { name: 'theme-mix', screen: () => <ThemeMixScreen />, label: 'Back', glyph: '←', title: 'Mix', testID: 'mix-back' },
  { name: 'settings folder', screen: () => <LearningSettingsScreen />, label: 'Back', glyph: '←', title: 'Learning', testID: 'settings-learning-back' },
  { name: 'mistakes report', screen: () => <MistakesReportScreen />, label: 'Back', glyph: '←', title: 'Mistakes', testID: 'mistakes-back' },
  { name: 'biology', screen: () => <BiologyScreen />, label: 'Close', glyph: '✕', title: 'Biolog', testID: 'biology-back' },
  { name: 'mistakes deck', screen: () => <MistakesDeckScreen />, label: 'Close', glyph: '✕', title: 'Mistakes', testID: 'mistakes-deck-back' },
];

const measure = (view: ReturnType<typeof render>, site: Site) => {
  const button = view.getByLabelText(site.label);
  const glyph = view.getByText(site.glyph);
  const title = view.getAllByText(new RegExp(site.title, 'i'))[0];
  let row: ReactTestInstance | null = glyph.parent;
  while (row && !(flat(row)?.flexDirection === 'row' && row.findAll(n => n === title).length)) row = row.parent;
  const kids = row!.children.filter((c): c is ReactTestInstance => typeof c !== 'string');
  return {
    row: flat(row!),
    button: { role: button.props.accessibilityRole, label: button.props.accessibilityLabel, testID: button.props.testID ?? null, style: flat(button) },
    glyph: flat(glyph),
    title: { text: title.props.children, style: flat(title), lines: title.props.numberOfLines ?? null },
    first: flat(kids[0]),
    spacer: flat(kids[kids.length - 1]),
  };
};

// Measured on the pre-refactor code (palette, then site).
const EXPECTED: Record<string, Record<string, unknown>> = {
 classic: {
  credits: {
   row: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 20,
    paddingBottom: 0
   },
   button: {
    role: 'button',
    label: 'Back',
    testID: null,
    style: {
     width: 44,
     height: 44,
     alignItems: 'center',
     justifyContent: 'center'
    }
   },
   glyph: {
    fontSize: 26,
    fontWeight: '700',
    color: '#1E293B'
   },
   title: {
    text: 'Credits',
    style: {
     fontSize: 22,
     fontWeight: '700',
     textAlign: 'center',
     flex: 1,
     color: '#1E293B'
    },
    lines: null
   },
   spacer: {
    width: 44,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center'
   }
  },
  themes: {
   row: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 20,
    paddingBottom: 0
   },
   button: {
    role: 'button',
    label: 'Back',
    testID: null,
    style: {
     width: 44,
     height: 44,
     alignItems: 'center',
     justifyContent: 'center'
    }
   },
   glyph: {
    fontSize: 26,
    fontWeight: '700',
    color: '#1E293B'
   },
   title: {
    text: 'Themes',
    style: {
     flex: 1,
     fontSize: 22,
     fontWeight: '700',
     textAlign: 'center',
     color: '#1E293B'
    },
    lines: null
   },
   spacer: {
    width: 44,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center'
   }
  },
  'theme-mix': {
   row: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 20,
    paddingBottom: 0
   },
   button: {
    role: 'button',
    label: 'Back',
    testID: null,
    style: {
     width: 44,
     height: 44,
     alignItems: 'center',
     justifyContent: 'center'
    }
   },
   glyph: {
    fontSize: 26,
    fontWeight: '700',
    color: '#1E293B'
   },
   title: {
    text: 'My mix',
    style: {
     flex: 1,
     fontSize: 22,
     fontWeight: '700',
     textAlign: 'center',
     color: '#1E293B'
    },
    lines: null
   },
   spacer: {
    width: 44,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center'
   }
  },
  'settings folder': {
   row: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 20,
    gap: 8
   },
   button: {
    role: 'button',
    label: 'Back',
    testID: null,
    style: {
     width: 44,
     height: 44,
     alignItems: 'center',
     justifyContent: 'center'
    }
   },
   glyph: {
    fontSize: 28,
    color: '#1E293B'
   },
   title: {
    text: 'Learning',
    style: {
     flex: 1,
     fontSize: 22,
     fontWeight: '700',
     textAlign: 'center',
     color: '#1E293B'
    },
    lines: null
   },
   spacer: {
    width: 44,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center'
   }
  },
  'mistakes report': {
   row: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 12
   },
   button: {
    role: 'button',
    label: 'Back',
    testID: null
   },
   glyph: {
    fontSize: 22,
    width: 32,
    color: '#1E293B'
   },
   title: {
    text: 'My mistakes',
    style: {
     flex: 1,
     textAlign: 'center',
     fontSize: 17,
     fontWeight: '700',
     color: '#1E293B'
    },
    lines: null
   },
   spacer: {
    width: 66
   }
  },
  biology: {
   row: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 12
   },
   button: {
    role: 'button',
    label: 'Close',
    testID: 'biology-back'
   },
   glyph: {
    color: '#1E293B',
    fontSize: 22,
    width: 32
   },
   title: {
    text: 'Biología 1.1',
    style: {
     flex: 1,
     textAlign: 'center',
     fontSize: 17,
     fontWeight: '700',
     color: '#1E293B'
    },
    lines: 1
   },
   spacer: {
    width: 66
   }
  },
  'mistakes deck': {
   row: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 12
   },
   button: {
    role: 'button',
    label: 'Close',
    testID: 'mistakes-deck-back'
   },
   glyph: {
    color: '#1E293B',
    fontSize: 22,
    width: 32
   },
   title: {
    text: 'My mistakes',
    style: {
     flex: 1,
     textAlign: 'center',
     fontSize: 17,
     fontWeight: '700',
     color: '#1E293B'
    },
    lines: 1
   },
   spacer: {
    width: 66
   }
  }
 },
 brand: {
  credits: {
   row: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 20,
    paddingBottom: 12,
    borderBottomWidth: 2.5,
    borderBottomColor: '#111111'
   },
   button: {
    role: 'button',
    label: 'Back',
    testID: 'credits-back',
    style: {
     backgroundColor: '#FFFFFF',
     borderWidth: 2.5,
     borderColor: '#111111',
     borderStyle: 'solid',
     width: 30,
     height: 30,
     alignItems: 'center',
     justifyContent: 'center'
    }
   },
   glyph: {
    fontSize: 20,
    fontWeight: '500',
    color: '#111111'
   },
   title: {
    text: 'Credits',
    style: {
     fontSize: 22,
     fontWeight: '500',
     textAlign: 'center',
     flex: 1,
     color: '#111111',
     textTransform: 'uppercase'
    },
    lines: null
   },
   spacer: {
    width: 44,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center'
   }
  },
  themes: {
   row: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 20,
    paddingBottom: 12,
    borderBottomWidth: 2.5,
    borderBottomColor: '#111111'
   },
   button: {
    role: 'button',
    label: 'Back',
    testID: 'themes-back',
    style: {
     backgroundColor: '#FFFFFF',
     borderWidth: 2.5,
     borderColor: '#111111',
     borderStyle: 'solid',
     width: 30,
     height: 30,
     alignItems: 'center',
     justifyContent: 'center'
    }
   },
   glyph: {
    fontSize: 20,
    fontWeight: '500',
    color: '#111111'
   },
   title: {
    text: 'Themes',
    style: {
     flex: 1,
     fontSize: 22,
     fontWeight: '500',
     textAlign: 'center',
     color: '#111111',
     textTransform: 'uppercase'
    },
    lines: null
   },
   spacer: {
    width: 44,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center'
   }
  },
  'theme-mix': {
   row: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 20,
    paddingBottom: 12,
    borderBottomWidth: 2.5,
    borderBottomColor: '#111111'
   },
   button: {
    role: 'button',
    label: 'Back',
    testID: 'mix-back',
    style: {
     backgroundColor: '#FFFFFF',
     borderWidth: 2.5,
     borderColor: '#111111',
     borderStyle: 'solid',
     width: 30,
     height: 30,
     alignItems: 'center',
     justifyContent: 'center'
    }
   },
   glyph: {
    fontSize: 20,
    fontWeight: '500',
    color: '#111111'
   },
   title: {
    text: 'My mix',
    style: {
     flex: 1,
     fontSize: 22,
     fontWeight: '500',
     textAlign: 'center',
     color: '#111111',
     textTransform: 'uppercase'
    },
    lines: null
   },
   spacer: {
    width: 44,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center'
   }
  },
  'settings folder': {
   row: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 20,
    gap: 8,
    borderBottomWidth: 2.5,
    borderBottomColor: '#111111',
    paddingBottom: 12
   },
   button: {
    role: 'button',
    label: 'Back',
    testID: 'settings-learning-back',
    style: {
     backgroundColor: '#FFFFFF',
     borderWidth: 2.5,
     borderColor: '#111111',
     borderStyle: 'solid',
     width: 30,
     height: 30,
     alignItems: 'center',
     justifyContent: 'center'
    }
   },
   glyph: {
    fontSize: 20,
    fontWeight: '500',
    color: '#111111'
   },
   title: {
    text: 'Learning',
    style: {
     flex: 1,
     fontSize: 22,
     fontWeight: '500',
     textAlign: 'center',
     color: '#111111',
     textTransform: 'uppercase'
    },
    lines: null
   },
   spacer: {
    width: 44,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center'
   }
  },
  'mistakes report': {
   row: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 12,
    borderBottomWidth: 2.5,
    borderBottomColor: '#111111',
    paddingBottom: 12
   },
   button: {
    role: 'button',
    label: 'Back',
    testID: 'mistakes-back',
    style: {
     backgroundColor: '#FFFFFF',
     borderWidth: 2.5,
     borderColor: '#111111',
     borderStyle: 'solid',
     width: 30,
     height: 30,
     alignItems: 'center',
     justifyContent: 'center'
    }
   },
   glyph: {
    fontSize: 20,
    fontWeight: '500',
    color: '#111111'
   },
   title: {
    text: 'My mistakes',
    style: {
     flex: 1,
     textAlign: 'center',
     fontSize: 17,
     fontWeight: '500',
     color: '#111111',
     textTransform: 'uppercase'
    },
    lines: null
   },
   spacer: {
    width: 66
   }
  },
  biology: {
   row: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 12,
    borderBottomWidth: 2.5,
    borderBottomColor: '#111111',
    paddingBottom: 12
   },
   button: {
    role: 'button',
    label: 'Close',
    testID: 'biology-back',
    style: {
     backgroundColor: '#FFFFFF',
     borderWidth: 2.5,
     borderColor: '#111111',
     borderStyle: 'solid',
     width: 34,
     height: 34,
     alignItems: 'center',
     justifyContent: 'center'
    }
   },
   glyph: {
    fontSize: 16,
    fontWeight: '500',
    color: '#111111'
   },
   title: {
    text: 'Biología 1.1',
    style: {
     flex: 1,
     textAlign: 'center',
     fontSize: 17,
     fontWeight: '500',
     color: '#111111',
     textTransform: 'uppercase'
    },
    lines: 1
   },
   spacer: {
    width: 66
   }
  },
  'mistakes deck': {
   row: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 12,
    borderBottomWidth: 2.5,
    borderBottomColor: '#111111',
    paddingBottom: 12
   },
   button: {
    role: 'button',
    label: 'Close',
    testID: 'mistakes-deck-back',
    style: {
     backgroundColor: '#FFFFFF',
     borderWidth: 2.5,
     borderColor: '#111111',
     borderStyle: 'solid',
     width: 34,
     height: 34,
     alignItems: 'center',
     justifyContent: 'center'
    }
   },
   glyph: {
    fontSize: 16,
    fontWeight: '500',
    color: '#111111'
   },
   title: {
    text: 'My mistakes',
    style: {
     flex: 1,
     textAlign: 'center',
     fontSize: 17,
     fontWeight: '500',
     color: '#111111',
     textTransform: 'uppercase'
    },
    lines: 1
   },
   spacer: {
    width: 66
   }
  }
 }
};

describe('screen header rows, before the shared component', () => {
  beforeAll(async () => {
    const result = validateMistakesPayload(sample);
    if (!result.ok) throw new Error(result.error);
    await getDb().saveMistakeBatch(result.batch.batchId, JSON.stringify(result.batch), '2026-09-23T10:00:00.000Z');
    await getDb().setOnboarding('en', 'es');
  });
  beforeEach(() => mockBack.mockClear());
  afterEach(() => setLanguage('en'));

  describe.each(['classic', 'brand'] as const)('palette %s', (palette) => {
    it.each(SITES)('$name', async (site) => {
      await getDb().setGrammarPalette(palette);
      const view = render(<ThemeProvider>{site.screen()}</ThemeProvider>);
      await flush();
      const m = measure(view, site);
      expect(m).toEqual(EXPECTED[palette][site.name]);
      fireEvent.press(view.getByLabelText(site.label));
      expect(mockBack).toHaveBeenCalledTimes(1);
      view.unmount();
    });
  });
});
