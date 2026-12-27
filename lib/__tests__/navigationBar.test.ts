import fs from 'fs';
import path from 'path';
import { renderHook } from '@testing-library/react-native';

import { useModalInsets } from '../useModalInsets';

// Android's three buttons lie over the bottom 48 dp of the window. The root layout keeps the stack screens clear of them
// (bottomGutter.test.ts); a Modal and a tab bar with a height of its own have to do it themselves. This reads the source, so
// a new one that forgets fails here, not on a phone.
const NAV_BAR = 48;
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 24, right: 0, bottom: 48, left: 0 }),
}));

const ROOT = path.resolve(__dirname, '../..');
const sources = ['app', 'components', 'lib'].flatMap((dir) =>
  (fs.readdirSync(path.join(ROOT, dir), { recursive: true }) as string[])
    .map((file) => path.join(dir, file).replace(/\\/g, '/'))
    .filter((file) => file.endsWith('.tsx') && !file.includes('__tests__')),
);
const read = (file: string) => fs.readFileSync(path.join(ROOT, file), 'utf8');

// Web only, whole screens of the sign-in gate: the browser keeps its page above the buttons.
const WEB_ONLY = ['components/cloud/CloudGate.tsx'];

describe('the navigation bar', () => {
  it('gets room under a sheet and around a dialog', () => {
    const { result } = renderHook(() => useModalInsets());
    expect(result.current.sheet(32)).toEqual({ paddingBottom: 32 + NAV_BAR });
    expect(result.current.overlay(24)).toEqual({ paddingTop: 24 + 24, paddingBottom: 24 + NAV_BAR });
  });

  it('is reckoned with in every Modal', () => {
    const modals = sources.filter((file) => /<Modal\b/.test(read(file)));
    expect(modals.length).toBeGreaterThan(5);
    const count = (text: string, re: RegExp) => (text.match(re) ?? []).length;
    const forgetful = modals.filter((file) => {
      const text = read(file);
      return !WEB_ONLY.includes(file) && count(text, /modalInsets\.(sheet|overlay)\(/g) < count(text, /<Modal\b/g);
    });
    expect(forgetful).toEqual([]);
  });

  it('is added to every fixed height of the bottom tab bar', () => {
    const style = read('app/(tabs)/_layout.tsx').match(/tabBarStyle: \{[\s\S]*?\n {8}\},/)![0];
    const heights = [...style.matchAll(/\bheight: (\d+)([^,}]*)/g)];
    expect(heights.length).toBeGreaterThan(0);
    expect(heights.filter(([, , rest]) => !/\+ (navigationBar|insets\.bottom)/.test(rest))).toEqual([]);
  });
});
