// The browser notifications of the daily reminder (the client is lib/webPush.ts, the browser side public/sw.js). A row is the address
// the browser's own push service gave, when the next reminder is due and how many are left: no account, no name. The push carries no
// text, so nothing has to be encrypted for it: the browser shows the text it stored itself. The key pair that signs the pushes (VAPID)
// is made here at the first question for it and stays in this storage, so there is no secret to set up.
import { secondsToNextUtcDay } from './logic';
import type { Reply } from './forum';

export const PUSH_DAYS = 7; // as many as on Android (lib/dailyReminder.ts): a week without the app ends them
export const PUSH_MAX_ROWS = 20_000;
export const PUSH_NEW_PER_DAY = 20; // from one address
export const PUSH_BATCH = 40; // one run of a Worker may make 50 requests
const DAY_MS = 86_400_000;
const MAX_AHEAD_MS = 2 * DAY_MS;
const ENDPOINT_MAX = 1000;
const TTL_SEC = 4 * 3600; // a browser that is off that long gets no late reminder
const TOKEN_SEC = 12 * 3600;
const TIMEOUT_MS = 10_000;
const CONTACT = 'https://kimacha.com';

// The push services of the browsers. Only these are ever called: the address comes from outside.
const SERVICES = ['fcm.googleapis.com', '.push.services.mozilla.com', '.push.apple.com', '.notify.windows.com'];

type Row = { endpoint: string; next_at: number; remaining: number };

export function createPushTables(sql: SqlStorage): void {
  sql.exec('CREATE TABLE IF NOT EXISTS push (endpoint TEXT PRIMARY KEY, next_at INTEGER NOT NULL, remaining INTEGER NOT NULL)');
  sql.exec('CREATE INDEX IF NOT EXISTS push_next ON push (next_at)');
  sql.exec('CREATE TABLE IF NOT EXISTS push_joins (ip TEXT NOT NULL, day TEXT NOT NULL, count INTEGER NOT NULL DEFAULT 0, PRIMARY KEY (ip, day))');
  sql.exec('CREATE TABLE IF NOT EXISTS push_key (id INTEGER PRIMARY KEY CHECK (id = 1), private_jwk TEXT NOT NULL, public_key TEXT NOT NULL)');
}

export function parseEndpoint(value: unknown): string | null {
  if (typeof value !== 'string' || value.length > ENDPOINT_MAX) return null;
  try {
    const url = new URL(value);
    const known = SERVICES.some((s) => (s.startsWith('.') ? url.hostname.endsWith(s) : url.hostname === s));
    return url.protocol === 'https:' && url.port === '' && url.username === '' && url.password === '' && known ? url.href : null;
  } catch {
    return null;
  }
}

const field = (body: unknown, name: string): unknown => (body && typeof body === 'object' ? (body as Record<string, unknown>)[name] : undefined);

/** Stores or moves the next reminder of one browser. */
export function subscribe(sql: SqlStorage, ip: string, body: unknown, now: number): Reply {
  const endpoint = parseEndpoint(field(body, 'endpoint'));
  const at = field(body, 'at');
  if (!endpoint || typeof at !== 'number' || !Number.isInteger(at) || at <= now || at > now + MAX_AHEAD_MS) return { status: 400, body: { error: 'bad_input' } };
  const known = sql.exec('SELECT 1 AS n FROM push WHERE endpoint = ?', endpoint).toArray().length > 0;
  if (!known) {
    const day = new Date(now).toISOString().slice(0, 10);
    sql.exec('DELETE FROM push_joins WHERE day < ?', day);
    const joined = sql.exec<{ count: number }>('SELECT count FROM push_joins WHERE ip = ? AND day = ?', ip, day).toArray()[0]?.count ?? 0;
    const rows = sql.exec<{ n: number }>('SELECT COUNT(*) AS n FROM push').toArray()[0].n;
    if (joined >= PUSH_NEW_PER_DAY || rows >= PUSH_MAX_ROWS) return { status: 429, body: { error: 'locked', retryAfterSec: secondsToNextUtcDay(now) } };
    sql.exec('INSERT INTO push_joins (ip, day, count) VALUES (?, ?, 1) ON CONFLICT (ip, day) DO UPDATE SET count = count + 1', ip, day);
  }
  sql.exec('INSERT OR REPLACE INTO push (endpoint, next_at, remaining) VALUES (?, ?, ?)', endpoint, at, PUSH_DAYS);
  return { status: 200, body: {} };
}

export function unsubscribe(sql: SqlStorage, body: unknown): Reply {
  const endpoint = parseEndpoint(field(body, 'endpoint'));
  if (!endpoint) return { status: 400, body: { error: 'bad_input' } };
  sql.exec('DELETE FROM push WHERE endpoint = ?', endpoint);
  return { status: 200, body: {} };
}

/** When the next reminder is due, or null. */
export const nextDue = (sql: SqlStorage): number | null => sql.exec<{ at: number | null }>('SELECT MIN(next_at) AS at FROM push').toArray()[0]?.at ?? null;

const base64url = (bytes: ArrayBuffer | Uint8Array): string =>
  btoa(String.fromCharCode(...new Uint8Array(bytes))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const EC = { name: 'ECDSA', namedCurve: 'P-256' };

/** The key pair, made once. Call it one after the other (KimachaUsers.serial), or two first calls make two. */
export async function pushKey(sql: SqlStorage): Promise<{ privateJwk: string; publicKey: string }> {
  const row = sql.exec<{ private_jwk: string; public_key: string }>('SELECT private_jwk, public_key FROM push_key WHERE id = 1').toArray()[0];
  if (row) return { privateJwk: row.private_jwk, publicKey: row.public_key };
  const pair = (await crypto.subtle.generateKey(EC, true, ['sign', 'verify'])) as CryptoKeyPair;
  const privateJwk = JSON.stringify(await crypto.subtle.exportKey('jwk', pair.privateKey));
  const publicKey = base64url((await crypto.subtle.exportKey('raw', pair.publicKey)) as ArrayBuffer);
  sql.exec('INSERT INTO push_key (id, private_jwk, public_key) VALUES (1, ?, ?)', privateJwk, publicKey);
  return { privateJwk, publicKey };
}

/** The signed header of a push to one push service (RFC 8292). */
export async function vapidHeader(key: { privateJwk: string; publicKey: string }, endpoint: string, now: number): Promise<string> {
  const text = (v: unknown) => base64url(new TextEncoder().encode(JSON.stringify(v)));
  const claims = `${text({ typ: 'JWT', alg: 'ES256' })}.${text({ aud: new URL(endpoint).origin, exp: Math.floor(now / 1000) + TOKEN_SEC, sub: CONTACT })}`;
  const signer = await crypto.subtle.importKey('jwk', JSON.parse(key.privateJwk) as JsonWebKey, EC, false, ['sign']);
  const signature = await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, signer, new TextEncoder().encode(claims));
  return `vapid t=${claims}.${base64url(signature)}, k=${key.publicKey}`;
}

/** Sends the reminders that are due, at most PUSH_BATCH; the caller sets the next alarm from nextDue. */
export async function sendDue(sql: SqlStorage, now: number, send: typeof fetch = fetch): Promise<void> {
  const rows = sql.exec<Row>('SELECT endpoint, next_at, remaining FROM push WHERE next_at <= ? ORDER BY next_at LIMIT ?', now, PUSH_BATCH).toArray();
  if (rows.length === 0) return;
  const key = await pushKey(sql);
  // Moved on before they are sent: a run that breaks off and is repeated never sends the same reminder twice.
  for (const row of rows) {
    if (row.remaining <= 1) sql.exec('DELETE FROM push WHERE endpoint = ?', row.endpoint);
    else sql.exec('UPDATE push SET next_at = ?, remaining = ? WHERE endpoint = ?', row.next_at + DAY_MS * Math.max(1, Math.ceil((now - row.next_at + 1) / DAY_MS)), row.remaining - 1, row.endpoint);
  }
  await Promise.all(
    rows.map(async ({ endpoint }) => {
      try {
        const res = await send(endpoint, {
          method: 'POST',
          headers: { Authorization: await vapidHeader(key, endpoint, now), TTL: String(TTL_SEC), Urgency: 'normal', 'Content-Length': '0' },
          redirect: 'manual',
          signal: AbortSignal.timeout(TIMEOUT_MS),
        });
        if (res.status === 404 || res.status === 410) sql.exec('DELETE FROM push WHERE endpoint = ?', endpoint); // the browser took the permission back
        else if (!res.ok) console.error('push refused', new URL(endpoint).hostname, res.status);
      } catch (e) {
        console.error('push failed', e);
      }
    }),
  );
}
