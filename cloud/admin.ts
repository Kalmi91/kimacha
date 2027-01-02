// The owner's admin page, served by the Worker at /admin. One self-contained HTML document (no external script, font or
// image); it asks for the admin key, keeps it in localStorage, reads /api/admin/stats, writes the news and moderates the forum. Keep the page free of
// backticks, `${` and backslashes: it is a template literal.
export const ADMIN_PAGE = `<!doctype html>
<html lang="hu">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex">
<title>Kimacha admin</title>
<style>
:root {
  --bg: #f6f7f9;
  --card: #ffffff;
  --text: #1c2430;
  --muted: #5d6877;
  --line: #d9dee6;
  --accent: #1a5fb4;
  --accent-text: #ffffff;
  --error: #b3261e;
}
@media (prefers-color-scheme: dark) {
  :root {
    --bg: #12161c;
    --card: #1a2029;
    --text: #e6eaf0;
    --muted: #98a2b3;
    --line: #2d3644;
    --accent: #6ea8f0;
    --accent-text: #0b1118;
    --error: #f2b8b5;
  }
}
* { box-sizing: border-box; }
body {
  margin: 0;
  padding: 16px;
  background: var(--bg);
  color: var(--text);
  font: 16px/1.4 system-ui, -apple-system, "Segoe UI", Roboto, sans-serif;
}
main { max-width: 960px; margin: 0 auto; }
h1 { font-size: 1.4rem; margin: 0 0 16px; }
h2 { font-size: 1.1rem; margin: 24px 0 8px; }
form { display: flex; flex-wrap: wrap; gap: 8px; margin-bottom: 16px; }
label { flex: 1 1 100%; color: var(--muted); font-size: 0.9rem; }
input {
  flex: 1 1 200px;
  min-width: 0;
  padding: 10px 12px;
  border: 1px solid var(--line);
  border-radius: 8px;
  background: var(--card);
  color: var(--text);
  font: inherit;
}
button {
  padding: 10px 18px;
  border: 0;
  border-radius: 8px;
  background: var(--accent);
  color: var(--accent-text);
  font: inherit;
  font-weight: 600;
  cursor: pointer;
}
#status { margin: 0 0 8px; color: var(--muted); }
#status.error { color: var(--error); }
.wrap { overflow-x: auto; border: 1px solid var(--line); border-radius: 8px; background: var(--card); }
table { border-collapse: collapse; width: 100%; }
th, td { padding: 8px 12px; text-align: left; white-space: nowrap; border-bottom: 1px solid var(--line); }
th { color: var(--muted); font-size: 0.85rem; font-weight: 600; }
#taskRows td { padding: 8px; white-space: normal; vertical-align: top; }
tr:last-child td { border-bottom: 0; }
th.num, td.num { text-align: right; }
#newsForm input, textarea { flex: 1 1 100%; }
textarea {
  min-height: 96px;
  padding: 10px 12px;
  border: 1px solid var(--line);
  border-radius: 8px;
  background: var(--card);
  color: var(--text);
  font: inherit;
  resize: vertical;
}
#newsStatus { margin: 0 0 8px; color: var(--muted); }
#newsStatus.error { color: var(--error); }
#newsList { padding: 0; list-style: none; }
#newsList li { display: flex; gap: 12px; align-items: center; padding: 8px 0; border-bottom: 1px solid var(--line); }
#newsList span { flex: 1; min-width: 0; overflow-wrap: anywhere; }
#forumForm input, #forumForm textarea { flex: 1 1 100%; }
#forumStatus { margin: 0 0 8px; color: var(--muted); }
#forumStatus.error { color: var(--error); }
#forumList { padding: 0; list-style: none; }
#forumList li { display: flex; flex-wrap: wrap; gap: 8px; padding: 12px 0; border-bottom: 1px solid var(--line); }
#forumList div { flex: 1 1 100%; min-width: 0; overflow-wrap: anywhere; white-space: pre-wrap; }
#forumList .meta { color: var(--muted); font-size: 0.85rem; }
#forumList .title { font-weight: 600; }
#forumList .reports { color: var(--error); font-weight: 600; }
#forumList .reply { display: flex; flex-wrap: wrap; gap: 8px; white-space: normal; }
#forumList .reply[hidden] { display: none; }
#forumBans { padding: 0; list-style: none; }
#forumBans li { display: flex; gap: 12px; align-items: center; padding: 8px 0; border-bottom: 1px solid var(--line); }
#forumBans span { flex: 1; min-width: 0; overflow-wrap: anywhere; }
</style>
</head>
<body>
<main>
<h1>Kimacha admin</h1>
<form id="form">
  <label for="key">Admin-kulcs</label>
  <input id="key" type="password" autocomplete="off" required>
  <button type="submit">Mutasd</button>
</form>
<p id="status"></p>
<section id="news" hidden>
<h2>Újdonságok</h2>
<form id="newsForm">
  <label for="news_en_title">Angol cím (kötelező)</label>
  <input id="news_en_title" type="text" maxlength="120" required>
  <label for="news_en_body">Angol szöveg (kötelező)</label>
  <textarea id="news_en_body" maxlength="4000" required></textarea>
  <label for="news_hu_title">Magyar cím (nem kötelező)</label>
  <input id="news_hu_title" type="text" maxlength="120">
  <label for="news_hu_body">Magyar szöveg (nem kötelező)</label>
  <textarea id="news_hu_body" maxlength="4000"></textarea>
  <label for="news_es_title">Spanyol cím (nem kötelező)</label>
  <input id="news_es_title" type="text" maxlength="120">
  <label for="news_es_body">Spanyol szöveg (nem kötelező)</label>
  <textarea id="news_es_body" maxlength="4000"></textarea>
  <label for="news_de_title">Német cím (nem kötelező)</label>
  <input id="news_de_title" type="text" maxlength="120">
  <label for="news_de_body">Német szöveg (nem kötelező)</label>
  <textarea id="news_de_body" maxlength="4000"></textarea>
  <button id="newsSend" type="submit">Közzététel</button>
</form>
<p id="newsStatus"></p>
<ul id="newsList"></ul>
</section>
<section id="forum" hidden>
<h2>Fórum</h2>
<form id="forumForm">
  <label for="forum_title">Új téma Kimacha néven: cím</label>
  <input id="forum_title" type="text" minlength="3" maxlength="100" required>
  <label for="forum_body">Szöveg</label>
  <textarea id="forum_body" maxlength="2000" required></textarea>
  <button id="forumSend" type="submit">Új téma</button>
</form>
<p id="forumStatus"></p>
<ul id="forumList"></ul>
<div id="forumBansBox" hidden>
<h2>Letiltva</h2>
<ul id="forumBans"></ul>
</div>
</section>
<div class="wrap" id="wrap" hidden>
<table>
<thead>
<tr><th>Név</th><th>Nyelvpár</th><th>Szint</th><th class="num">Szó</th><th class="num">Nyelvtan lecke</th><th class="num">Mondat</th><th class="num">Történet, hallgatás</th><th class="num">Vizsga</th><th class="num">Perc (7 nap)</th><th class="num">Perc összesen</th><th class="num">Aktív napok</th><th>Utolsó aktív nap</th><th class="num">XP</th><th class="num">Sorozat (most/max)</th><th class="num">Belépések</th><th>Utolsó belépés</th><th>Első belépés</th><th>Utolsó mentés</th><th class="num">Haladás (KB)</th></tr>
</thead>
<tbody id="rows"></tbody>
</table>
<h2>Ki mit használ (perc, legutóbbi 14 nap)</h2>
<table>
<thead>
<tr><th>Név</th><th>Hol</th><th class="num">XP</th><th class="num">Perc</th><th class="num">Szavak</th><th class="num">Nyelvtan</th><th class="num">Mondatok</th><th class="num">Beszéd</th><th class="num">Gyakorlás</th><th class="num">Vizsga</th><th class="num">Egyéb</th><th>Utolsó küldés</th></tr>
</thead>
<tbody id="playerRows"></tbody>
</table>
<h2>Mit javítsunk először (utóbbi négy hét)</h2>
<p id="stepStatus"></p>
<ol id="firstList"></ol>
<h2>Mennyire nehéz (jó válaszok, cél: 80%)</h2>
<table>
<thead>
<tr><th>Rész</th><th>Szint</th><th class="num">Jó %</th><th class="num">Válasz</th><th>Ez most</th></tr>
</thead>
<tbody id="levelRows"></tbody>
</table>
<h2>Hányan használják (eszközök, név nélkül)</h2>
<table>
<thead>
<tr><th>Hol</th><th class="num">Ma</th><th class="num">Ezen a héten</th><th class="num">Ebben a hónapban</th><th class="num">Eddig összesen</th><th>Verzió (e heti napok)</th></tr>
</thead>
<tbody id="useRows"></tbody>
</table>
<h2>Nehéz feladatok (utóbbi négy hét)</h2>
<table>
<thead>
<tr><th>Hol</th><th>Rész</th><th>Feladat</th><th>Kinek</th><th class="num">Rossz %</th><th class="num" title="rossz % az azt megelőző négy hétben">Előtte</th><th class="num">Válasz</th><th>Fő hiba</th><th class="num" title="átlagos idő másodpercben">Mp</th><th class="num" title="segítséget kért">Segítség</th><th class="num" title="itt hagyta abba az appot">Kilépett</th></tr>
</thead>
<tbody id="taskRows"></tbody>
</table>
<h2>Meddig jutnak (képernyők)</h2>
<table>
<thead>
<tr><th>Hol</th><th>Képernyő</th><th class="num">Megnyitotta</th><th class="num">Elkezdte</th><th class="num">Végigcsinálta</th><th class="num">Feladat egy kezdésre</th><th class="num">Itt lépett ki</th></tr>
</thead>
<tbody id="screenRows"></tbody>
</table>
<h2>Egy tanuló útja (aki igent mondott)</h2>
<label for="trailCode">Kód</label>
<select id="trailCode"></select>
<table>
<thead>
<tr><th>Mikor</th><th>Rész</th><th>Hol</th><th>Mi történt</th></tr>
</thead>
<tbody id="trailRows"></tbody>
</table>
<h2>Források (megosztott linkek)</h2>
<table>
<thead>
<tr><th>src</th><th class="num">site</th><th class="num">open</th><th class="num">start</th><th class="num">cards5</th><th class="num">account</th><th class="num">return</th><th>Első nap</th><th>Utolsó nap</th></tr>
</thead>
<tbody id="funnelRows"></tbody>
</table>
<h2>Hibák</h2>
<p id="crashStatus"></p>
<table>
<thead>
<tr><th>Verzió</th><th>Hol</th><th>Fajta</th><th>Üzenet</th><th>Hely</th><th class="num">Db</th><th>Első nap</th><th>Utolsó nap</th><th>Jelezve</th></tr>
</thead>
<tbody id="crashRows"></tbody>
</table>
</div>
</main>
<script>
(function () {
  var STORE = 'kimacha-admin-key';
  var keyInput = document.getElementById('key');
  var statusEl = document.getElementById('status');
  var wrap = document.getElementById('wrap');
  var rowsEl = document.getElementById('rows');

  function readKey() {
    try { return localStorage.getItem(STORE) || ''; } catch (e) { return ''; }
  }
  function saveKey(k) {
    try { localStorage.setItem(STORE, k); } catch (e) {}
  }
  function clearKey() {
    try { localStorage.removeItem(STORE); } catch (e) {}
  }
  function say(text, isError) {
    statusEl.textContent = text;
    statusEl.className = isError ? 'error' : '';
  }
  function when(iso) {
    return iso ? new Date(iso).toLocaleString('hu-HU') : '-';
  }
  function day(ymd) {
    if (!ymd) return '-';
    var p = ymd.split('-');
    return new Date(Number(p[0]), Number(p[1]) - 1, Number(p[2])).toLocaleDateString('hu-HU');
  }
  function cell(tr, text, cls) {
    var td = document.createElement('td');
    td.textContent = text;
    if (cls) td.className = cls;
    tr.appendChild(td);
  }
  function show(users) {
    say(users.length + ' fiók', false);
    rowsEl.textContent = '';
    users.forEach(function (u) {
      var tr = document.createElement('tr');
      cell(tr, u.name);
      cell(tr, u.pair || '-');
      cell(tr, u.level || '-');
      ['words', 'grammar', 'sentences', 'speaking', 'exams'].forEach(function (part) {
        cell(tr, String(u.done[part]), 'num');
      });
      cell(tr, String(u.minutes7d), 'num');
      cell(tr, String(u.minutesTotal), 'num');
      cell(tr, String(u.activeDays), 'num');
      cell(tr, day(u.lastActiveDay));
      cell(tr, String(u.xpTotal), 'num');
      cell(tr, u.streak + '/' + u.longestStreak, 'num');
      cell(tr, String(u.logins), 'num');
      cell(tr, when(u.lastLogin));
      cell(tr, when(u.firstLogin));
      cell(tr, when(u.lastSave));
      cell(tr, String(u.progressKb), 'num');
      rowsEl.appendChild(tr);
    });
    wrap.hidden = false;
  }
  function showPlayers(players) {
    var el = document.getElementById('playerRows');
    el.textContent = '';
    (players || []).forEach(function (p) {
      var tr = document.createElement('tr');
      cell(tr, p.name);
      cell(tr, p.web ? 'web' : 'app');
      cell(tr, String(p.xp), 'num');
      cell(tr, String(p.minutes), 'num');
      ['words', 'grammar', 'sentences', 'speaking', 'practice', 'exam', 'other'].forEach(function (section) {
        cell(tr, String(p.sections[section] || 0), 'num');
      });
      cell(tr, when(p.lastPush));
      el.appendChild(tr);
    });
  }
  function showFunnel(funnel) {
    var el = document.getElementById('funnelRows');
    el.textContent = '';
    (funnel || []).forEach(function (f) {
      var tr = document.createElement('tr');
      cell(tr, f.src);
      cell(tr, String(f.site), 'num');
      cell(tr, String(f.open), 'num');
      cell(tr, String(f.start), 'num');
      cell(tr, String(f.cards5), 'num');
      cell(tr, String(f.account), 'num');
      cell(tr, String(f['return']), 'num');
      cell(tr, day(f.firstDay));
      cell(tr, day(f.lastDay));
      el.appendChild(tr);
    });
  }
  var PLACES = { screen: 'Képernyő', words: 'Szavak', grammar: 'Nyelvtan', sentences: 'Mondatok', listening: 'Hallgatás', exam: 'Vizsga' };
  var HAPPENED = { o: 'megnyitotta', r: 'jó', w: 'rossz', h: 'segítséget kért', f: 'végigcsinálta', l: 'kilépett', b: 'hamar visszajött' };
  // the codes of lib/stepDetail.ts
  var MISTAKES = { '#empty': 'nem tudta, nem írt semmit', '#accent': 'csak az ékezet', '#typo': 'elgépelés', '#order': 'rossz szórend', '#missing': 'kimaradt egy szó', '#extra': 'eggyel több szó', '#word': 'egy szó rossz', '#other': 'egészen mást írt' };
  var SCREENS = { '/': 'Szavak', '/course': 'Nyelvtan (lista)', '/sentences': 'Mondatok', '/speak': 'Beszéd', '/listening': 'Hallgatás', '/practice': 'Gyakorlás', '/board': 'Ranglista', '/mistakes/random': 'Hibáim', '/stats': 'Haladás', '/exam-tab': 'Vizsga (lista)', '/exam': 'Szintvizsga', '/mock-exam': 'Próbavizsga', '/placement': 'Szintfelmérő', '/settings': 'Beállítások', '/community': 'Közösség', '/onboarding': 'Első beállítás', '/missed-words': 'Elrontott szavak', '/mistakes': 'Hibáim', '/grammar/random': 'Nyelvtan, vegyes kör', '/grammar/level-test': 'Nyelvtan, szintteszt', '/grammar/small-test': 'Nyelvtan, kis teszt', '/grammar/big-test': 'Nyelvtan, nagy teszt', '/grammar/sounds': 'Betűk és hangok' };
  function mistake(wrong) {
    if (!wrong) return '-';
    return MISTAKES[wrong] || '„' + wrong + '”';
  }
  function percent(part, all) {
    return all ? Math.round((100 * part) / all) + '%' : '-';
  }
  function screenName(r) {
    return SCREENS[r.item] || r.text || r.item;
  }
  // one line in plain words, with what the numbers point to
  function advice(r) {
    var all = r.good + r.bad;
    var share = r.wrongCount / r.bad;
    if (r.wrong === '#accent') return 'Csak az ékezet hiányzik: fogadjuk el, vagy tanítsuk külön.';
    if (r.wrong === '#typo') return 'Főleg elgépelik: lehetne elnézőbb az ellenőrzés.';
    if (r.wrong === '#order') return 'A szórend a gond: kell róla egy rövid magyarázat.';
    if (r.wrong === '#empty') return 'Nem tudják: kerüljön később sorra, vagy előbb mutassuk meg.';
    if (r.wrong && r.wrong[0] !== '#' && share >= 0.5) return 'Ugyanazt a rossz választ jelölik: nézzük meg, nem jó-e az is, vagy magyarázzuk el a különbséget.';
    if (r.bad / all >= 0.6) return 'Többen rontják el, mint ahányan tudják: túl korán jön, vagy nem világos a kérdés.';
    return 'Nehezebb a célnál: egy könnyebb lépés kellene elé.';
  }
  function platformName(p) {
    return p === 'web' ? 'web' : 'app';
  }
  function fill(id, rows, write) {
    var el = document.getElementById(id);
    el.textContent = '';
    rows.forEach(function (r) {
      var tr = document.createElement('tr');
      write(tr, r);
      el.appendChild(tr);
    });
  }
  function adminGet(url, key) {
    return fetch(url, { headers: { Authorization: 'Bearer ' + key } }).then(function (res) {
      if (!res.ok) throw new Error(String(res.status));
      return res.json();
    });
  }
  function stepsFailed(e) {
    var status = document.getElementById('stepStatus');
    status.textContent = 'Hiba: a lépések nem jöttek meg. (' + e.message + ')';
    status.className = 'error';
  }
  function loadTrail(key, code) {
    fill('trailRows', [], null);
    if (!code) return;
    adminGet('/api/admin/trail?code=' + code, key)
      .then(function (data) {
        if (document.getElementById('trailCode').value !== code) return;
        fill('trailRows', data.steps.reverse(), function (tr, s) {
          cell(tr, when(s[0] * 1000));
          cell(tr, PLACES[s[1]]);
          cell(tr, s[1] === 'screen' ? SCREENS[s[2]] || s[2] : s[2]);
          cell(tr, HAPPENED[s[3]] + (s[4] ? ' (' + mistake(s[4]) + ')' : ''), s[3] === 'w' || s[3] === 'l' ? 'error' : '');
        });
      })
      .catch(stepsFailed);
  }
  function loadSteps(key) {
    document.getElementById('stepStatus').textContent = '';
    adminGet('/api/admin/steps', key)
      .then(function (data) {
        var list = document.getElementById('firstList');
        list.textContent = '';
        data.first.forEach(function (r) {
          var all = r.good + r.bad;
          var li = document.createElement('li');
          var name = document.createElement('b');
          name.textContent = PLACES[r.place] + ', ' + (r.text || r.item);
          li.appendChild(name);
          li.appendChild(document.createTextNode(' (' + platformName(r.platform) + '): ' + all + ' válaszból ' + r.bad + ' rossz. ' + (r.wrong ? 'Leggyakrabban: ' + mistake(r.wrong) + ' (' + r.wrongCount + '). ' : '') + advice(r)));
          li.title = r.item;
          list.appendChild(li);
        });
        if (!data.first.length) document.getElementById('stepStatus').textContent = 'Még nincs elég válasz. Egy feladat öt választól kerül ide.';
        fill('levelRows', data.levels, function (tr, r) {
          var right = r.good / (r.good + r.bad);
          cell(tr, PLACES[r.place]);
          cell(tr, r.level);
          cell(tr, percent(r.good, r.good + r.bad), 'num');
          cell(tr, String(r.good + r.bad), 'num');
          cell(tr, r.good + r.bad < 20 ? 'még kevés válasz' : right < 0.7 ? 'túl nehéz' : right > 0.9 ? 'túl könnyű' : 'jó');
        });
        fill('useRows', data.use, function (tr, u) {
          cell(tr, platformName(u.platform));
          [u.today, u.week, u.month, u.all].forEach(function (n) { cell(tr, String(n), 'num'); });
          cell(tr, data.versions.filter(function (v) { return v.platform === u.platform; }).map(function (v) { return v.version + ': ' + v.uses; }).join(', ') || '-');
        });
        fill('taskRows', data.tasks, function (tr, r) {
          var all = r.good + r.bad;
          cell(tr, platformName(r.platform));
          cell(tr, PLACES[r.place]);
          cell(tr, r.text || r.item);
          tr.lastChild.title = r.item;
          cell(tr, r.who ? r.who.split(',').join(', ') : '-');
          cell(tr, percent(r.bad, all), 'num');
          cell(tr, r.before === null ? '-' : Math.round(100 * r.before) + '%', 'num');
          cell(tr, String(all), 'num');
          cell(tr, mistake(r.wrong));
          cell(tr, r.timed ? String(Math.round(r.secs / r.timed)) : '-', 'num');
          cell(tr, String(r.helped), 'num');
          cell(tr, String(Math.max(0, r.quits)), 'num');
        });
        fill('screenRows', data.screens, function (tr, r) {
          cell(tr, platformName(r.platform));
          cell(tr, screenName(r));
          tr.lastChild.title = r.item;
          cell(tr, String(r.opened), 'num');
          cell(tr, String(r.started), 'num');
          cell(tr, r.finished ? String(r.finished) : '-', 'num');
          cell(tr, r.started ? String(Math.round(r.answers / r.started)) : '-', 'num');
          cell(tr, String(Math.max(0, r.quits)), 'num');
        });
        var select = document.getElementById('trailCode');
        select.textContent = '';
        data.trails.forEach(function (t) {
          var option = document.createElement('option');
          option.value = t.code;
          option.textContent = t.code + ' (' + platformName(t.platform) + ', ' + when(t.last) + ')';
          select.appendChild(option);
        });
        select.onchange = function () { loadTrail(key, select.value); };
        loadTrail(key, select.value);
      })
      .catch(stepsFailed);
  }
  function loadCrashes(key) {
    var status = document.getElementById('crashStatus');
    var el = document.getElementById('crashRows');
    el.textContent = '';
    status.textContent = '';
    fetch('/api/admin/crashes', { headers: { Authorization: 'Bearer ' + key } })
      .then(function (res) {
        if (!res.ok) throw new Error(String(res.status));
        return res.json();
      })
      .then(function (data) {
        status.textContent = data.items.length + ' féle hiba' + (data.notify ? '' : '. Az automatikus jelzés nincs beállítva (CRASH_NOTIFY_URL).');
        status.className = data.notify ? '' : 'error';
        data.items.forEach(function (c) {
          var tr = document.createElement('tr');
          cell(tr, c.version);
          cell(tr, c.platform);
          cell(tr, c.event);
          cell(tr, c.message);
          cell(tr, c.stack.split(String.fromCharCode(10))[0]);
          tr.lastChild.title = c.stack;
          cell(tr, String(c.count), 'num');
          cell(tr, day(c.firstDay));
          cell(tr, day(c.lastDay));
          cell(tr, day(c.notifiedDay));
          el.appendChild(tr);
        });
      })
      .catch(function (e) {
        status.textContent = 'Hiba: a hibalista nem jött meg. (' + e.message + ')';
        status.className = 'error';
      });
  }
  var newsEl = document.getElementById('news');
  var newsForm = document.getElementById('newsForm');
  var newsSend = document.getElementById('newsSend');
  var newsStatus = document.getElementById('newsStatus');
  var newsList = document.getElementById('newsList');
  var adminKey = '';

  function sayNews(text, isError) {
    newsStatus.textContent = text;
    newsStatus.className = isError ? 'error' : '';
  }
  function newsCall(url, method, body) {
    var headers = { Authorization: 'Bearer ' + adminKey };
    if (body) headers['Content-Type'] = 'application/json';
    return fetch(url, { method: method, headers: headers, body: body }).then(function (res) {
      if (!res.ok) throw new Error(String(res.status));
      return res.json();
    });
  }
  function loadNews() {
    newsCall('/api/news', 'GET')
      .then(function (data) {
        newsList.textContent = '';
        data.items.forEach(function (n) {
          var li = document.createElement('li');
          var text = document.createElement('span');
          text.textContent = new Date(n.createdAt).toLocaleDateString('hu-HU') + ' ' + n.texts.en.title;
          var del = document.createElement('button');
          del.type = 'button';
          del.textContent = 'Törlés';
          del.addEventListener('click', function () {
            removeNews(n);
          });
          li.appendChild(text);
          li.appendChild(del);
          newsList.appendChild(li);
        });
      })
      .catch(function () {
        sayNews('Hiba: a lista nem jött meg.', true);
      });
  }
  function removeNews(n) {
    if (!confirm('Törlöd? ' + n.texts.en.title)) return;
    newsCall('/api/admin/news?id=' + n.id, 'DELETE')
      .then(function () {
        sayNews('Törölve.', false);
        loadNews();
      })
      .catch(function (e) {
        sayNews('Hiba, nem törlődött: ' + e.message, true);
      });
  }
  newsForm.addEventListener('submit', function (ev) {
    ev.preventDefault();
    if (!confirm('Kiteszed? Mindenki látja, aki megnyitja a Kimachát.')) return;
    var texts = {};
    ['en', 'hu', 'es', 'de'].forEach(function (lang) {
      texts[lang] = {
        title: document.getElementById('news_' + lang + '_title').value,
        body: document.getElementById('news_' + lang + '_body').value
      };
    });
    newsSend.disabled = true;
    sayNews('Küldés...', false);
    newsCall('/api/admin/news', 'POST', JSON.stringify({ texts: texts }))
      .then(function () {
        newsSend.disabled = false;
        newsForm.reset();
        sayNews('Kint van.', false);
        loadNews();
      })
      .catch(function (e) {
        newsSend.disabled = false;
        sayNews(e.message === '400' ? 'Nem ment ki: egy nyelvnél csak a cím vagy csak a szöveg van kitöltve, vagy túl hosszú.' : 'Nem ment ki, próbáld újra. (' + e.message + ')', true);
      });
  });

  var forumEl = document.getElementById('forum');
  var forumForm = document.getElementById('forumForm');
  var forumSend = document.getElementById('forumSend');
  var forumStatus = document.getElementById('forumStatus');
  var forumList = document.getElementById('forumList');
  var forumBansBox = document.getElementById('forumBansBox');
  var forumBans = document.getElementById('forumBans');
  var drafts = {};

  function sayForum(text, isError) {
    forumStatus.textContent = text;
    forumStatus.className = isError ? 'error' : '';
  }
  function add(parent, tag, text, cls) {
    var el = document.createElement(tag);
    if (text) el.textContent = text;
    if (cls) el.className = cls;
    parent.appendChild(el);
    return el;
  }
  function button(parent, text, onClick) {
    var el = add(parent, 'button', text);
    el.type = 'button';
    el.addEventListener('click', function () {
      onClick(el);
    });
    return el;
  }
  function forumAction(btn, url, method, body, done, after) {
    btn.disabled = true;
    sayForum('Küldés...', false);
    newsCall(url, method, body && JSON.stringify(body))
      .then(function () {
        btn.disabled = false;
        if (after) after();
        sayForum(done, false);
        loadForum();
      })
      .catch(function (e) {
        btn.disabled = false;
        sayForum('Hiba, nem sikerült: ' + e.message, true);
      });
  }
  function forumItem(item) {
    var id = item.kind + item.id;
    var query = '?kind=' + item.kind + '&id=' + item.id;
    var target = { kind: item.kind, id: item.id };
    var li = add(forumList, 'li');
    var who = item.official ? item.nick : item.nick + ' (' + item.account + ')';
    add(li, 'div', new Date(item.createdAt).toLocaleString('hu-HU') + ' ' + who + (item.kind === 'post' ? ' válaszolt' : ' új témát nyitott') + (item.banned ? ', letiltva' : ''), 'meta');
    add(li, 'div', item.title, 'title');
    add(li, 'div', item.body);
    if (item.reports) add(li, 'div', item.reports + ' jelentés', 'reports');
    var box;
    button(li, 'Válasz', function () {
      box.hidden = !box.hidden;
    });
    button(li, 'Törlés', function (btn) {
      if (!confirm(item.kind === 'topic' ? 'Törlöd a témát minden válaszával? ' + item.title : 'Törlöd ezt a választ? ' + item.body)) return;
      forumAction(btn, '/api/admin/forum/item' + query, 'DELETE', null, 'Törölve.');
    });
    if (!item.official) {
      button(li, 'Minden üzenete törlése', function (btn) {
        if (!confirm('Törlöd ' + who + ' minden üzenetét? A témáira adott válaszok is törlődnek, és nem vonható vissza.')) return;
        forumAction(btn, '/api/admin/forum/author' + query, 'DELETE', null, 'Törölve.');
      });
      button(li, item.banned ? 'Feloldás' : 'Letiltás', function (btn) {
        if (item.banned) {
          forumAction(btn, '/api/admin/forum/ban' + query, 'DELETE', null, 'Feloldva.');
        } else if (confirm('Letiltod? ' + who + ' nem írhat többet.')) {
          forumAction(btn, '/api/admin/forum/ban', 'POST', target, 'Letiltva.');
        }
      });
    }
    if (item.reports) {
      button(li, 'Rendben van', function (btn) {
        forumAction(btn, '/api/admin/forum/clear', 'POST', target, 'Jelentések törölve.');
      });
    }
    box = add(li, 'div', '', 'reply');
    box.hidden = !drafts[id];
    var input = add(box, 'textarea');
    input.maxLength = 2000;
    input.value = drafts[id] || '';
    input.addEventListener('input', function () {
      drafts[id] = input.value;
    });
    button(box, 'Küldés', function (btn) {
      if (!input.value.trim()) return;
      forumAction(btn, '/api/admin/forum/post', 'POST', { topicId: item.topicId, body: input.value }, 'Elküldve.', function () {
        delete drafts[id];
      });
    });
  }
  function forumBan(ban) {
    var li = add(forumBans, 'li');
    add(li, 'span', ban.account + ' (' + new Date(ban.createdAt).toLocaleDateString('hu-HU') + ')');
    button(li, 'Feloldás', function (btn) {
      forumAction(btn, '/api/admin/forum/ban?account=' + encodeURIComponent(ban.account), 'DELETE', null, 'Feloldva.');
    });
  }
  function loadForum() {
    newsCall('/api/admin/forum', 'GET')
      .then(function (data) {
        forumList.textContent = '';
        data.items.forEach(forumItem);
        forumBans.textContent = '';
        data.bans.forEach(forumBan);
        forumBansBox.hidden = !data.bans.length;
      })
      .catch(function () {
        sayForum('Hiba: a fórum nem jött meg.', true);
      });
  }
  forumForm.addEventListener('submit', function (ev) {
    ev.preventDefault();
    var topic = { title: document.getElementById('forum_title').value, body: document.getElementById('forum_body').value };
    forumAction(forumSend, '/api/admin/forum/post', 'POST', topic, 'Kint van.', function () {
      forumForm.reset();
    });
  });

  function load(key) {
    wrap.hidden = true;
    newsEl.hidden = true;
    forumEl.hidden = true;
    say('Betöltés...', false);
    fetch('/api/admin/stats', { headers: { Authorization: 'Bearer ' + key } })
      .then(function (res) {
        if (res.status === 401) {
          clearKey();
          say('Rossz kulcs.', true);
          return null;
        }
        if (!res.ok) {
          say('Hiba: ' + res.status, true);
          return null;
        }
        saveKey(key);
        return res.json();
      })
      .then(function (data) {
        if (data) {
          show(data.users);
          showPlayers(data.players);
          showFunnel(data.funnel);
          loadSteps(key);
          loadCrashes(key);
          adminKey = key;
          newsEl.hidden = false;
          loadNews();
          forumEl.hidden = false;
          loadForum();
        }
      })
      .catch(function () {
        say('Hiba: hálózat', true);
      });
  }

  document.getElementById('form').addEventListener('submit', function (ev) {
    ev.preventDefault();
    var key = keyInput.value.trim();
    if (key) load(key);
  });

  var saved = readKey();
  if (saved) {
    keyInput.value = saved;
    load(saved);
  }
})();
</script>
</body>
</html>
`;
