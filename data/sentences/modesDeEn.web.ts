// Web twin of modesDeEn.ts (Metro picks it on web): the web bundle would pass Cloudflare's 25 MiB limit with these sentences in it, so
// they are a content pack that the web gate fetches at start (lib/games/content/webPacks.ts, scripts/build-web-content.mjs).
import { packEntry } from '@/lib/games/content/webPacks';
import type { SharedData } from './modesDeEn';

export const modesDeEn = (): SharedData => ({ grow: packEntry<SharedData['grow']>('sentences-de-en', 'grow'), talks: packEntry<SharedData['talks']>('sentences-de-en', 'talks') });
