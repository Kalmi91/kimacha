// The web never gets here (components/learn/useDockLift.ts reads the visual viewport); this twin keeps the native store out of its bundle.
import type { KeyboardMetrics } from 'react-native';

export const keyboardHeight = (metrics: KeyboardMetrics | undefined, _bottomInset: number): number => metrics?.height ?? 0;
