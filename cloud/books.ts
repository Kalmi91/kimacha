// The audiobooks of the Listening screen: /books/catalogue.json and /books/<book>/<part>.mp3, read from the R2 bucket. The bucket has
// no public address of its own: everything goes through here and is kept in Cloudflare's cache, because reads of the bucket are counted
// and are free only up to a monthly limit. scripts/audiobook-upload.mjs fills the bucket.
// No 'cloudflare:workers' import, so lib/cloud/__tests__/books.test.ts can run it under jest.

type StoredFile = { body: ReadableStream; size: number; httpEtag: string };
/** The part of an R2 bucket that is used here. */
export type BooksEnv = { BOOKS?: { get(key: string): Promise<StoredFile | null> } };
type BooksCache = Pick<Cache, 'match' | 'put'>;

const PREFIX = '/books/';
const KEY = /^(?:catalogue\.json|[a-z0-9][a-z0-9-]{0,79}\/\d{3,}-\d{2,}\.mp3)$/;
const HOUR = 3600;

const refuse = (status: number, headers: Record<string, string> = {}) => new Response(null, { status, headers: { 'Cache-Control': 'no-store', ...headers } });

/** The answer to a /books/ request, or null for any other address. */
export async function handleBooks(req: Request, env: BooksEnv, cache: BooksCache): Promise<Response | null> {
  const url = new URL(req.url);
  if (!url.pathname.startsWith(PREFIX)) return null;
  if (req.method !== 'GET' && req.method !== 'HEAD') return refuse(405, { Allow: 'GET, HEAD' });
  const key = url.pathname.slice(PREFIX.length);
  if (!KEY.test(key) || !env.BOOKS) return refuse(404);

  // without the query, or ?1, ?2, … would go past the cache to the bucket every time
  const address = `${url.origin}${url.pathname}`;
  const range = req.headers.get('Range');
  // the cache answers a Range request itself, with the piece
  const wanted = new Request(address, range ? { headers: { Range: range } } : undefined);
  let found = await cache.match(wanted);
  if (!found) {
    const object = await env.BOOKS.get(key);
    if (!object) return refuse(404);
    const isPart = key.endsWith('.mp3');
    const whole = new Response(object.body, {
      headers: {
        'Content-Type': isPart ? 'audio/mpeg' : 'application/json; charset=utf-8',
        'Content-Length': String(object.size),
        'Accept-Ranges': 'bytes',
        ETag: object.httpEtag,
        // a part never changes under its name (the upload refuses that); a new book shows up within the hour
        'Cache-Control': `public, max-age=${isPart ? 30 * 24 * HOUR : HOUR}`,
      },
    });
    const rest = whole.clone();
    await cache.put(new Request(address), whole);
    found = range ? ((await cache.match(wanted)) ?? rest) : rest;
  }
  return req.method === 'HEAD' ? new Response(null, found) : found;
}
