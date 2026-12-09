import { Platform } from 'react-native';
import { IS_PLAY_BUILD } from '@/lib/buildFlavor';

// The key is inlined by Metro at bundle time (EXPO_PUBLIC_*), like lib/buildFlavor.ts reads its own variable.
export function talkKey(): string | null {
  const key = process.env.EXPO_PUBLIC_KIMACHA_TALK_KEY;
  return key ? key : null;
}

// The AI conversation exists only in the sideloaded APK that carries a key: never on web, never in the Play build.
export function talkAvailable(): boolean {
  return Platform.OS !== 'web' && !IS_PLAY_BUILD && talkKey() !== null;
}

export type TalkModelChoice = 'fast' | 'strong';
export const TALK_MODELS = { fast: 'claude-haiku-5-5', strong: 'claude-sonnet-5-5' } as const;
export const TALK_DEFAULT_MODEL: TalkModelChoice = 'fast';
