// The updates of the sideload app (lib/selfUpdate.ts): /updates/js, /updates/native, /updates/file/<sha256>, /updates/apk/<build>/<n>,
// read from the R2 bucket under app/. scripts/app-update.mjs fills it.
// The app and its bundle carry the maintainer's AI key, so nothing here is public: without the key of the build the answer is 404,
// before the bucket is touched (its reads are counted), and nothing goes into a cache.
// No 'cloudflare:workers' import, so lib/cloud/__tests__/updates.test.ts can run it under jest.
import { safeEqual } from './logic';

type StoredFile = { body: ReadableStream; size: number; text(): Promise<string>; httpMetadata?: { contentEncoding?: string } };
/** The part of an R2 bucket that is used here. */
export type UpdatesEnv = { BOOKS?: { get(key: string): Promise<StoredFile | null> }; UPDATE_KEY?: string };

/** app/js/<runtime>.json: what an APK should run. `id` null = what is inside the APK, since `at`. */
type Current = { id: string | null; at: string };

const PREFIX = '/updates/';
const FILE = /^(?:file\/[0-9a-f]{64}|apk\/\d+\/\d+)$/;
const PRIVATE = { 'Cache-Control': 'private, no-store' };
// https://docs.expo.dev/technical-specs/expo-updates-1/
const PROTOCOL = { ...PRIVATE, 'expo-protocol-version': '1', 'expo-sfv-version': '0' };

const nothing = (status = 404) => new Response(null, { status, headers: PRIVATE });

function send(file: StoredFile, headers: Record<string, string>): Response {
  const encoding = file.httpMetadata?.contentEncoding;
  // the bundle is stored compressed and goes out as it is
  if (encoding) return new Response(file.body, { headers: { ...headers, 'Content-Encoding': encoding }, encodeBody: 'manual' } as ResponseInit);
  return new Response(file.body, { headers: { ...headers, 'Content-Length': String(file.size) } });
}

function backToTheApk(at: string): Response {
  const directive = JSON.stringify({ type: 'rollBackToEmbedded', parameters: { commitTime: at } });
  const body = `--kimacha\r\nContent-Disposition: form-data; name="directive"\r\nContent-Type: application/json\r\n\r\n${directive}\r\n--kimacha--\r\n`;
  return new Response(body, { headers: { ...PROTOCOL, 'Content-Type': 'multipart/mixed; boundary=kimacha' } });
}

async function jsUpdate(req: Request, bucket: NonNullable<UpdatesEnv['BOOKS']>): Promise<Response> {
  const upToDate = new Response(null, { status: 204, headers: PROTOCOL });
  const runtime = req.headers.get('Expo-Runtime-Version') ?? '';
  if (!/^\d+$/.test(runtime)) return nothing(400);
  const pointer = await bucket.get(`app/js/${runtime}.json`);
  if (!pointer) return upToDate;
  const { id, at } = JSON.parse(await pointer.text()) as Current;
  const running = req.headers.get('Expo-Current-Update-ID')?.toLowerCase();
  if (id === null) return running === req.headers.get('Expo-Embedded-Update-ID')?.toLowerCase() ? upToDate : backToTheApk(at);
  if (id === running) return upToDate;
  const manifest = await bucket.get(`app/js/${id}/manifest.json`);
  return manifest ? send(manifest, { ...PROTOCOL, 'Content-Type': 'application/expo+json' }) : nothing();
}

/** The answer to an /updates/ request, or null for any other address. */
export async function handleUpdates(req: Request, env: UpdatesEnv): Promise<Response | null> {
  const { pathname } = new URL(req.url);
  if (!pathname.startsWith(PREFIX)) return null;
  if (!env.BOOKS || !env.UPDATE_KEY || !safeEqual(req.headers.get('Kimacha-Update-Key') ?? '', env.UPDATE_KEY)) return nothing();
  if (req.method !== 'GET') return nothing(405);
  const path = pathname.slice(PREFIX.length);
  if (path === 'js') return jsUpdate(req, env.BOOKS);
  if (path !== 'native' && !FILE.test(path)) return nothing();
  const file = await env.BOOKS.get(path === 'native' ? 'app/native.json' : `app/${path}`);
  return file ? send(file, { ...PRIVATE, 'Content-Type': path === 'native' ? 'application/json' : 'application/octet-stream' }) : nothing();
}
