// The move of the web app to a new address. localStorage belongs to an address, so a learner who opens the new one would be
// signed out and would lose the place in started lessons: the old address posts its storage to the new one, once.
// No 'cloudflare:workers' import, so lib/cloud/__tests__/move.test.ts can run it under jest.

export type MoveEnv = {
  APP_ORIGIN?: string;
  OLD_ORIGIN?: string;
};

// The /admin page's key stays where it was typed in: it must not travel.
const ADMIN_STORE = 'kimacha-admin-key';
const SESSION_STORE = 'kimacha.cloud.session';
const MOVED_STORE = 'kimacha.moved';
const MAX_STATE_CHARS = 6_000_000;

// JSON that can stand inside a <script>: no `<` can close the tag, and no raw line separator can end a line in the script.
function scriptJson(value: unknown): string {
  return JSON.stringify(value).replace(/</g, '\\u003c').replace(/\u2028/g, '\\u2028').replace(/\u2029/g, '\\u2029');
}

function escapeHtml(text: string): string {
  return text.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

function page(head: string, body: string, headers: Record<string, string> = {}): Response {
  const html = `<!doctype html>
<html>
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Kimacha</title>${head}
</head>
<body>
${body}
</body>
</html>`;
  return new Response(html, { headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store', ...headers } });
}

// The script runs while the page is still loading, so the browser replaces the history entry and Back does not loop.
// The stored values are posted, never put into a URL: one of them is the sign-in token.
function handOverPage(app: string): Response {
  return page(
    `\n<link rel="canonical" href="${escapeHtml(app)}/">`,
    `<p><a href="${escapeHtml(app)}/">Kimacha</a></p>
<script>
(function () {
  var app = ${scriptJson(app)};
  var to = location.pathname + location.search + location.hash;
  var data = {};
  var count = 0;
  try {
    for (var i = 0; i < localStorage.length; i++) {
      var key = localStorage.key(i);
      if (key === ${scriptJson(ADMIN_STORE)}) continue;
      data[key] = localStorage.getItem(key);
      count++;
    }
  } catch (e) {
    count = 0;
  }
  if (!count) {
    location.replace(app + to);
    return;
  }
  var form = document.createElement('form');
  form.method = 'post';
  form.action = app + '/move';
  form.enctype = 'multipart/form-data';
  var fields = { state: JSON.stringify(data), to: to };
  for (var name in fields) {
    var input = document.createElement('input');
    input.type = 'hidden';
    input.name = name;
    input.value = fields[name];
    form.appendChild(input);
  }
  document.body.appendChild(form);
  form.submit();
})();
</script>`,
  );
}

// Writes only into a browser that has neither taken a hand-over nor signed in at the new address.
function arrivalPage(data: Record<string, string>, to: string): Response {
  return page(
    '',
    `<p><a href="${escapeHtml(to)}">Kimacha</a></p>
<script type="application/json" id="kimacha-move">${scriptJson(data)}</script>
<script>
(function () {
  try {
    var session = ${scriptJson(SESSION_STORE)};
    if (localStorage.getItem(${scriptJson(MOVED_STORE)}) === null && localStorage.getItem(session) === null) {
      var data = JSON.parse(document.getElementById('kimacha-move').textContent);
      // the session first: if the storage fills up, the sign-in is the entry that must have made it
      var keys = Object.keys(data).sort(function (a, b) {
        return (b === session) - (a === session);
      });
      for (var i = 0; i < keys.length; i++) {
        try {
          localStorage.setItem(keys[i], data[keys[i]]);
        } catch (e) {}
      }
    }
    localStorage.setItem(${scriptJson(MOVED_STORE)}, '1');
  } catch (e) {}
  location.replace(${scriptJson(to)});
})();
</script>`,
    { 'X-Robots-Tag': 'noindex' },
  );
}

function parseState(state: unknown): Record<string, string> | null {
  if (typeof state !== 'string' || state.length > MAX_STATE_CHARS) return null;
  const parsed: unknown = JSON.parse(state);
  if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) return null;
  if (!Object.values(parsed).every((v) => typeof v === 'string')) return null;
  const data = parsed as Record<string, string>;
  delete data[ADMIN_STORE];
  return data;
}

// Only a path of the new address. `//host` is refused too: as a relative address it would leave the site.
function safePath(to: unknown, app: string): string {
  if (typeof to !== 'string') return '/';
  try {
    const url = new URL(to, app);
    if (url.origin !== app || url.pathname === '/move' || url.pathname.startsWith('//')) return '/';
    return url.pathname + url.search + url.hash;
  } catch {
    return '/';
  }
}

function home(): Response {
  return new Response(null, { status: 303, headers: { Location: '/', 'Cache-Control': 'no-store' } });
}

/** The pages of the move, or null when the request is not part of it and is served as always. */
export async function handleMove(req: Request, env: MoveEnv): Promise<Response | null> {
  const { APP_ORIGIN: app, OLD_ORIGIN: old } = env;
  if (!app || !old || app === old) return null;
  const url = new URL(req.url);

  if (url.origin === old) {
    // page navigations only: an open tab also fetches `/` (lib/cloud/staleBundle.ts) and must keep getting the app
    const mode = req.headers.get('Sec-Fetch-Mode');
    const navigation = mode ? mode === 'navigate' : (req.headers.get('Accept') ?? '').includes('text/html');
    return req.method === 'GET' && navigation ? handOverPage(app) : null;
  }

  if (url.origin !== app || url.pathname !== '/move') return null;
  // another site must not be able to plant a session here
  if (req.method !== 'POST' || req.headers.get('Origin') !== old) return home();
  try {
    // the root typecheck sees React Native's FormData, which declares no get()
    const form = (await req.formData()) as unknown as { get(name: string): unknown };
    const data = parseState(form.get('state'));
    return data ? arrivalPage(data, safePath(form.get('to'), app)) : home();
  } catch {
    return home();
  }
}
