import { useEffect, useState } from 'react';
import { Keyboard, Platform } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { keyboardHeight } from '@/lib/keyboardHeight';
import { WEB_KEYBOARD_MIN_PX } from '@/lib/webKeyboard';

// On the web build react-native-web fires no Keyboard events, so a phone browser's open keyboard is
// seen through the visual viewport instead: the part of the window the keyboard covers.

// The typing card had two Check buttons (the in-card one and the older one
// below the card); there is one now, docked to the bottom edge of this screen,
// right above the keyboard.
//
// Three tries to place it, and the reason the first two missed was never the
// keyboard height, it was what sat under the container:
//   1. lifted the bar by the reported keyboard height, and the visible TAB BAR
//     below the container ate that much of the lift (a ~49 dp gap).
//   2. measured instead, and mixed window coordinates with the keyboard's screen
//     coordinates, so the bar slid under the keys.
//   3. asked the window to resize, which an edge-to-edge Android window does not
//     do (the IME arrives as an inset), so the bar stayed at the screen bottom,
//     completely behind the keyboard.
// With `tabBarHideOnKeyboard` the container now ends AT the bottom of
// the screen while typing, which is exactly where the reported keyboard height is
// measured from, so the plain arithmetic is the correct one after all.
//
// the keyboard event reports the height of the KEYS ONLY. On a phone with the
// three-button navigation bar the keyboard sits ON TOP of that bar, so its top edge is
// kbHeight + the bottom safe-area inset above the screen bottom. Lifting by the raw
// height left the bar a navigation bar too low, which is why it stayed behind the keys.
//
// shared out of app/(tabs)/index.tsx so the PCIC tab's docked Check bar can
// lift the same way (it was pinned to bottom: 0, so it sat behind the open keyboard).
export function useDockLift() {
  const [kbHeight, setKbHeight] = useState(0);
  const { bottom: bottomInset } = useSafeAreaInsets();

  // 'Did' events, not 'Will': Android only fires those.
  useEffect(() => {
    if (Platform.OS === 'web') {
      // The fallback for browsers that ignore `interactive-widget=resizes-content` (app/+html.tsx, e.g. Safari).
      // Where it is honored the layout shrinks with the keyboard, the difference is 0 and nothing is lifted twice.
      const vv = typeof window !== 'undefined' ? window.visualViewport : null;
      if (!vv) return;
      const update = () => {
        const covered = Math.max(0, Math.round(window.innerHeight - vv.height - vv.offsetTop));
        setKbHeight(covered < WEB_KEYBOARD_MIN_PX ? 0 : covered);
      };
      update();
      vv.addEventListener('resize', update);
      vv.addEventListener('scroll', update);
      return () => { vv.removeEventListener('resize', update); vv.removeEventListener('scroll', update); };
    }
    // Android sends no event to a screen that appears while the keyboard is already up (it stays up from one typed screen to
    // the next), so the bar stayed behind the keys: the first height is read here.
    const read = () => setKbHeight(keyboardHeight(Keyboard.metrics(), bottomInset));
    read();
    const show = Keyboard.addListener('keyboardDidShow', (e) => setKbHeight(keyboardHeight(e.endCoordinates, bottomInset)));
    const hide = Keyboard.addListener('keyboardDidHide', () => setKbHeight(0));
    return () => { show.remove(); hide.remove(); };
  }, [bottomInset]);

  // how far the docked bar has to sit above the bottom of this screen. With the keyboard closed: nothing, the screen
  // itself already ends above the navigation bar (the tab bar or lib/bottomGutter.ts holds that room; adding it here
  // too left an empty band as high as the three buttons under the docked bar). With it open, the keys plus the bar.
  const dockLift = kbHeight > 0 ? kbHeight + bottomInset : 0;

  return { dockLift, kbHeight };
}
