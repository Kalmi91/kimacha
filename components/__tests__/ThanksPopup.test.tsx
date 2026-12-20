import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { fireEvent, render } from '@testing-library/react-native';
import ThanksPopup from '../ThanksPopup';
import { thanksKey } from '@/lib/thanksPopup';

// The jest env has no localStorage: a tiny in-memory one stands in for the browser's.
function useMemoryStorage() {
  const map = new Map<string, string>();
  Object.defineProperty(globalThis, 'localStorage', {
    value: {
      getItem: (k: string) => (map.has(k) ? map.get(k)! : null),
      setItem: (k: string, v: string) => void map.set(k, v),
      clear: () => map.clear(),
    },
    configurable: true,
    writable: true,
  });
}

let mockVersion: string | undefined = '1.0.0';
jest.mock('expo-constants', () => ({
  __esModule: true,
  default: { get expoConfig() { return { version: mockVersion }; } },
}));
jest.mock('@/data/thanks.json', () => ({
  __esModule: true,
  default: {
    '1.0.0': { update: ['Zsike', 'Hoa'], earlier: ['Sylvia', 'Ramzy'] },
    '1.1.0': { update: ['Pablo'], earlier: ['Zsike', 'Hoa', 'Sylvia', 'Ramzy'] },
  },
}));

describe('ThanksPopup', () => {
  beforeEach(() => {
    useMemoryStorage();
    mockVersion = '1.0.0';
  });

  it('shows once on a new version with an entry, and not again after close', () => {
    const first = render(<ThanksPopup waiting={false} />);
    expect(first.getByTestId('thanks-popup')).toBeTruthy();
    fireEvent.press(first.getByTestId('thanks-popup-close'));
    expect(first.queryByTestId('thanks-popup')).toBeNull();
    first.unmount();
    const second = render(<ThanksPopup waiting={false} />);
    expect(second.queryByTestId('thanks-popup')).toBeNull();
  });

  it('shows again for a later version with an entry', () => {
    const first = render(<ThanksPopup waiting={false} />);
    fireEvent.press(first.getByTestId('thanks-popup-close'));
    first.unmount();
    mockVersion = '1.1.0';
    const later = render(<ThanksPopup waiting={false} />);
    expect(later.getByTestId('thanks-popup')).toBeTruthy();
  });

  it('never shows when the version has no entry', () => {
    mockVersion = '9.9.9';
    const { queryByTestId } = render(<ThanksPopup waiting={false} />);
    expect(queryByTestId('thanks-popup')).toBeNull();
  });

  it('never shows on top of onboarding, but comes once it is done', () => {
    const { queryByTestId, rerender } = render(<ThanksPopup waiting />);
    expect(queryByTestId('thanks-popup')).toBeNull();
    rerender(<ThanksPopup waiting={false} />);
    expect(queryByTestId('thanks-popup')).toBeTruthy();
  });

  it('renders both sections with the exact names', () => {
    const { getByTestId, getByText } = render(<ThanksPopup waiting={false} />);
    expect(getByText('In this update, thanks to:')).toBeTruthy();
    expect(getByText('Thanks to everyone who sent feedback before:')).toBeTruthy();
    expect(getByTestId('thanks-update').props.children).toBe('Zsike, Hoa');
    expect(getByTestId('thanks-earlier').props.children).toBe('Sylvia, Ramzy');
  });

  it('play-through: open, read, close', () => {
    const { getByText, queryByTestId } = render(<ThanksPopup waiting={false} />);
    expect(getByText('Thank you for your feedback!')).toBeTruthy();
    expect(getByText('Zsike, Hoa')).toBeTruthy();
    fireEvent.press(getByText('Close'));
    expect(queryByTestId('thanks-popup')).toBeNull();
    expect(globalThis.localStorage.getItem(thanksKey('1.0.0'))).toBe('1');
  });
});

describe('data/thanks.json (the real file is mocked above, so this reads it directly)', () => {
  it('has the approved names in order for the next release', () => {
    const real = jest.requireActual('@/data/thanks.json') as Record<string, { update: string[]; earlier: string[] }>;
    expect(real['4.2.34']).toEqual({
      update: ['Zsike', 'Hoa'],
      earlier: ['Sylvia', 'Ramzy', 'Sarah Anderson', 'LeartiB', 'Brian Kessler', 'Kristina', 'Cornelia', 'Pablo', 'Gary', 'Paintwet', 'Kiss Judith', 'Ludmila', 'Amelotte', 'sanna'],
    });
  });

  it('thanks the same names again in 4.2.36, as 4.2.34 was on the web for a day only', () => {
    const real = jest.requireActual('@/data/thanks.json') as Record<string, { update: string[]; earlier: string[] }>;
    expect(real['4.2.36']).toEqual(real['4.2.34']);
  });
});

describe('app/_layout.tsx', () => {
  it('mounts the popup on the web only, not in the APK', () => {
    const layout = readFileSync(join(__dirname, '../../app/_layout.tsx'), 'utf8');
    expect(layout.match(/<ThanksPopup\b/g)).toHaveLength(1);
    expect(layout).toMatch(/\{Platform\.OS === 'web' && \(\s*<ThanksPopup\b/);
  });
});
