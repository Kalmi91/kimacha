// Web twin of a2Files.ts (Metro picks it on web): read from a content pack that the web gate fetches at start
// (lib/games/content/webPacks.ts, scripts/build-web-content.mjs), because the web bundle may not pass Cloudflare's 25 MiB limit.
import { packEntry } from '@/lib/games/content/webPacks';
import type { A2TopicId } from './a2Topics';

export const a2File = (topic: A2TopicId): unknown => packEntry('practice-es', topic);
