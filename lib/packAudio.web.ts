// Web twin of lib/packAudio.ts: plays one recorded clip of the web voices (lib/webVoices.ts) through a shared
// audio element. `path` is the clip ref that neuralPackFile gives on the web. Same callback rules as native.

import { playWebClip, stopWebClip } from './webVoices';

export interface PackPlayOptions {
  rate?: number;
  onDone?: () => void;
  onStopped?: () => void;
  onFail?: () => void;
}

export function stopPack(): void {
  stopWebClip();
}

export function playPackFile(path: string, options: PackPlayOptions = {}): void {
  playWebClip(path, options);
}
