// The Settings "Biología" switch: phone only, default off. Off on web whatever is stored.

import { useCallback, useEffect, useState } from 'react';
import { Platform } from 'react-native';
import { getBiologyEnabled, setBiologyEnabled } from './storage';

export function useBiologySwitch(active: boolean) {
  const [enabled, setEnabled] = useState(false);
  const available = Platform.OS !== 'web';

  useEffect(() => {
    if (!active || !available) return;
    let alive = true;
    void getBiologyEnabled().then((v) => {
      if (alive) setEnabled(v);
    });
    return () => {
      alive = false;
    };
  }, [active, available]);

  const toggle = useCallback(async (v: boolean) => {
    setEnabled(v);
    await setBiologyEnabled(v);
  }, []);

  return { available, enabled: available && enabled, toggle };
}
