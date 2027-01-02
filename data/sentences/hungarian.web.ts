// Web twin of hungarian.ts (Metro picks it on web): read from a content pack that the web gate fetches at start
// (lib/games/content/webPacks.ts, scripts/build-web-content.mjs), because the web bundle may not pass Cloudflare's 25 MiB limit.
import { packEntry } from '@/lib/games/content/webPacks';
import type { HuData } from './hungarian';

export const hungarianData = (): HuData => ({ grow: packEntry<HuData['grow']>('sentences-hu', 'grow'), talks: packEntry<HuData['talks']>('sentences-hu', 'talks') });
