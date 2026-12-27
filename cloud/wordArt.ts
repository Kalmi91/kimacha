// The looks' own word pictures: /word-art/<look>/<pack>/<key>.webp, cut from the packs of the web build (scripts/lib/word-art-packs.mjs
// writes them and says why). No 'cloudflare:workers' import, so lib/cloud/__tests__/wordArt.test.ts can run it under jest.
type WordArtEnv = { ASSETS: { fetch(req: Request): Promise<Response> } };

const ADDRESS = /^\/word-art\/([a-z]+)\/(\d+)\/([a-z0-9-]+)\.webp$/;
const refuse = (status: number, headers: Record<string, string> = {}) => new Response(null, { status, headers: { 'Cache-Control': 'no-store', ...headers } });

/** The answer to a /word-art/ request, or null for any other address. */
export async function handleWordArt(req: Request, env: WordArtEnv): Promise<Response | null> {
  const url = new URL(req.url);
  if (!url.pathname.startsWith('/word-art/')) return null;
  if (req.method !== 'GET' && req.method !== 'HEAD') return refuse(405, { Allow: 'GET, HEAD' });
  const m = ADDRESS.exec(url.pathname);
  if (!m) return refuse(404);
  const found = await env.ASSETS.fetch(new Request(`${url.origin}/word-art-packs/${m[1]}-${m[2]}.bin`));
  // a missing file is answered with the app's page (single-page-application), not with a 404
  if (!found.ok || found.headers.get('Content-Type')?.startsWith('text/html')) return refuse(404);
  const pack = await found.arrayBuffer();
  const start = 4 + new DataView(pack).getUint32(0, true);
  const index = JSON.parse(new TextDecoder().decode(new Uint8Array(pack, 4, start - 4))) as Record<string, [number, number]>;
  if (!Object.hasOwn(index, m[3])) return refuse(404);
  const [at, length] = index[m[3]];
  // the address carries the version of the look's pictures (?v=), so a picture never changes under it
  const headers = { 'Content-Type': 'image/webp', 'Content-Length': String(length), 'Cache-Control': 'public, max-age=31536000, immutable' };
  return new Response(req.method === 'HEAD' ? null : new Uint8Array(pack, start + at, length), { headers });
}
