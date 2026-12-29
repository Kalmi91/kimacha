// `?learn=hu` on a shared link: the visitor already said what they want to learn by clicking it, so the onboarding leaves out its
// two language questions. The interface language is the web gate's (the browser's), and only the gate reads the link. A pair that
// is not supported (a Hungarian browser on ?learn=hu) goes the usual way.
import type { PcicTarget } from '@/data/pcic';
import { supportedPairs } from '@/lib/languages';

let target: string | null = null;

/** Read once at the start: the router replaces the address before the onboarding opens. */
export function captureLearnLink(search: string = typeof window === 'undefined' ? '' : window.location?.search ?? ''): void {
  target = new URLSearchParams(search).get('learn');
}

/** The learned language the link asks for, when it can be learned from `source`. */
export function learnLinkTarget(source: string): PcicTarget | null {
  return supportedPairs.some(([from, to]) => from === source && to === target) ? (target as PcicTarget) : null;
}
