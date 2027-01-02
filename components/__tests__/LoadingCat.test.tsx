// While something loads the look's own cat plays; an older look keeps the spinner, and no look borrows another one's cat.
import { readFileSync, readdirSync, statSync } from 'fs';
import { join } from 'path';

import { AccessibilityInfo, ActivityIndicator, Animated } from 'react-native';
import { act, render } from '@testing-library/react-native';

import LoadingCat, { smooth } from '@/components/LoadingCat';
import { LOADING_CATS, LOADING_CAT_SIZE } from '@/components/loadingCatLayers';
import { SKINS, type SkinId } from '@/constants/Skins';

let mockSkin: SkinId = 'night' as SkinId;
jest.mock('@/lib/useSkin', () => ({ useSkin: () => ({ skin: jest.requireActual('@/constants/Skins').SKINS[mockSkin], mode: 'dark' }) }));

const looks = Object.entries(SKINS).filter(([, skin]) => skin.look);

it.each(looks.map(([id, skin]) => [id, skin.look!]))('%s has its own cat', (id, look) => {
  mockSkin = id as SkinId;
  const r = render(<LoadingCat />);
  expect(r.getByTestId(`loading-cat-${look}`, { includeHiddenElements: true })).toBeTruthy();
  expect(r.UNSAFE_queryByType(ActivityIndicator)).toBeNull();
  r.unmount();
});

it('an older look keeps the spinner', () => {
  mockSkin = Object.keys(SKINS).find((id) => !SKINS[id as SkinId].look) as SkinId;
  const r = render(<LoadingCat />);
  expect(r.UNSAFE_getByType(ActivityIndicator)).toBeTruthy();
  expect(r.queryByTestId('loading-cat')).toBeNull();
});

it('plays, but stands still when the phone asks for less motion', async () => {
  mockSkin = looks[0][0] as SkinId;
  const timing = jest.spyOn(Animated, 'timing');
  const clocks = () => timing.mock.calls.filter(([, config]) => config.delay === undefined).length;
  const still = jest.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockResolvedValue(true);
  let r = render(<LoadingCat />);
  await act(async () => {});
  expect(clocks()).toBe(0);
  r.unmount();
  still.mockResolvedValue(false);
  r = render(<LoadingCat />);
  await act(async () => {});
  expect(clocks()).toBe(1);
  r.unmount();
  timing.mockRestore();
  still.mockRestore();
});

it('the drawings: every look different, each play ends where it starts, small files', () => {
  const dir = join(__dirname, '../../assets/images/loading-cats');
  const files = readdirSync(dir).filter((f) => f.endsWith('.webp'));
  const lookOf = new Map<string, string>();
  for (const f of files) {
    const picture = readFileSync(join(dir, f)).toString('base64');
    const look = f.split('-')[0];
    expect(lookOf.get(picture) ?? look).toBe(look);
    lookOf.set(picture, look);
  }
  expect(files.reduce((sum, f) => sum + statSync(join(dir, f)).size, 0)).toBeLessThan(220 * 1024);
  for (const { parts } of Object.values(LOADING_CATS)) {
    expect(parts.filter((part) => Object.keys(part.motion).length > 0).length).toBeGreaterThan(2);
    for (const { box, motion } of parts) {
      expect(box.left + box.width).toBeLessThanOrEqual(LOADING_CAT_SIZE.width);
      expect(box.top + box.height).toBeLessThanOrEqual(LOADING_CAT_SIZE.height);
      for (const keys of [motion.rotate, motion.x, motion.y, motion.opacity]) {
        if (!keys) continue;
        const { inputRange } = smooth(keys, motion.linear);
        expect(inputRange).toEqual([...inputRange].sort((a, b) => a - b));
        expect([keys[0][0], keys[keys.length - 1][0]]).toEqual([0, 1]);
        // an invisible part may jump back to its start
        const hidden = motion.opacity?.[0][1] === 0 && motion.opacity[motion.opacity.length - 1][1] === 0;
        if (!hidden) expect((keys[keys.length - 1][1] - keys[0][1]) % 360).toBeCloseTo(0);
      }
    }
  }
});
