/**
 * @jest-environment jsdom
 */
// The forum part of the owner's /admin page (cloud/admin.ts): the page script runs against jsdom and a fake server.
import { ADMIN_PAGE } from '../../../cloud/admin';

const script = ADMIN_PAGE.slice(ADMIN_PAGE.indexOf('<script>') + 8, ADMIN_PAGE.indexOf('</script>'));
const markup = ADMIN_PAGE.slice(ADMIN_PAGE.indexOf('<main>'), ADMIN_PAGE.indexOf('<script>'));

const base = { kind: 'topic', id: 1, topicId: 1, title: '<img src=x>', body: 'Body', nick: 'Ann', account: 'anna', official: false, createdAt: 0, reports: 0, banned: false };

type Call = { url: string; method: string; body: any };

const flush = async () => {
  for (let i = 0; i < 20; i++) await Promise.resolve();
};

const byId = (id: string) => document.getElementById(id) as any;
const buttons = () => Array.from(byId('forumList').querySelectorAll('button')) as HTMLButtonElement[];
const button = (text: string) => buttons().find((b) => b.textContent === text)!;

async function openPage(items: object[] = [base], bans: object[] = []) {
  const calls: Call[] = [];
  const server = { fail: false };
  global.fetch = jest.fn(async (url: string, init: any = {}) => {
    const method = init.method ?? 'GET';
    if (method !== 'GET') calls.push({ url, method, body: init.body ? JSON.parse(init.body) : undefined });
    const data = url === '/api/admin/stats' ? { users: [], funnel: [] } : url === '/api/news' ? { items: [] } : url === '/api/admin/forum' ? { items, bans } : { id: 2 };
    const failed = server.fail && method !== 'GET';
    return { ok: !failed, status: failed ? 500 : 200, json: async () => data };
  }) as any;
  document.body.innerHTML = markup;
  localStorage.setItem('kimacha-admin-key', 'k'.repeat(32));
  new Function(script)();
  await flush();
  return { calls, server };
}

const publish = () => {
  byId('forum_title').value = 'New topic';
  byId('forum_body').value = 'Text';
  byId('forumForm').dispatchEvent(new Event('submit', { cancelable: true }));
};

beforeEach(() => {
  window.confirm = jest.fn(() => true);
});

describe('admin page: forum', () => {
  it('shows the section below the news, with stored text as text only', async () => {
    await openPage([{ ...base, reports: 2 }]);
    expect(byId('forum').hidden).toBe(false);
    expect(ADMIN_PAGE.indexOf('<section id="news"')).toBeLessThan(ADMIN_PAGE.indexOf('<section id="forum"'));
    expect(byId('forumList').textContent).toContain('<img src=x>');
    expect(byId('forumList').textContent).toContain('Ann (anna)');
    expect(byId('forumList').querySelector('img')).toBeNull();
    expect(byId('forumList').querySelector('.reports').textContent).toBe('2 jelentés');
  });

  it('publishes a topic and empties the form; the button is off while the request runs', async () => {
    const { calls } = await openPage();
    publish();
    expect(byId('forumSend').disabled).toBe(true);
    await flush();
    expect(calls).toEqual([{ url: '/api/admin/forum/post', method: 'POST', body: { title: 'New topic', body: 'Text' } }]);
    expect(byId('forumSend').disabled).toBe(false);
    expect(byId('forum_title').value).toBe('');
  });

  it('keeps the typed topic and reply when sending fails', async () => {
    const { calls, server } = await openPage();
    server.fail = true;
    publish();
    await flush();
    expect([byId('forum_title').value, byId('forum_body').value, byId('forumStatus').className]).toEqual(['New topic', 'Text', 'error']);
    button('Válasz').click();
    const input = byId('forumList').querySelector('textarea');
    input.value = 'My answer';
    input.dispatchEvent(new Event('input'));
    button('Küldés').click();
    await flush();
    expect(calls[1]).toEqual({ url: '/api/admin/forum/post', method: 'POST', body: { topicId: 1, body: 'My answer' } });
    expect(byId('forumList').querySelector('textarea').value).toBe('My answer');
    expect(button('Küldés').disabled).toBe(false);
  });

  it('asks before it deletes or bans', async () => {
    const { calls } = await openPage();
    window.confirm = jest.fn(() => false);
    button('Törlés').click();
    button('Letiltás').click();
    await flush();
    expect(window.confirm).toHaveBeenCalledTimes(2);
    expect(calls).toEqual([]);
    window.confirm = jest.fn(() => true);
    button('Törlés').click();
    await flush();
    button('Letiltás').click();
    await flush();
    expect(calls).toEqual([
      { url: '/api/admin/forum/item?kind=topic&id=1', method: 'DELETE', body: undefined },
      { url: '/api/admin/forum/ban', method: 'POST', body: { kind: 'topic', id: 1 } },
    ]);
  });

  it('removes everything of a writer only after a yes', async () => {
    const { calls } = await openPage();
    window.confirm = jest.fn(() => false);
    button('Minden üzenete törlése').click();
    await flush();
    expect(calls).toEqual([]);
    window.confirm = jest.fn(() => true);
    button('Minden üzenete törlése').click();
    await flush();
    expect(calls).toEqual([{ url: '/api/admin/forum/author?kind=topic&id=1', method: 'DELETE', body: undefined }]);
  });

  it('lists the banned accounts as text, each with an unban button, and hides an empty list', async () => {
    await openPage();
    expect(byId('forumBansBox').hidden).toBe(true);
    const { calls } = await openPage([], [{ account: '<img src=x> & Co', createdAt: 0 }]);
    expect(byId('forumBansBox').hidden).toBe(false);
    expect(byId('forumBansBox').textContent).toContain('<img src=x> & Co');
    expect(byId('forumBans').querySelector('img')).toBeNull();
    byId('forumBans').querySelector('button').click();
    await flush();
    expect(calls).toEqual([{ url: '/api/admin/forum/ban?account=%3Cimg%20src%3Dx%3E%20%26%20Co', method: 'DELETE', body: undefined }]);
  });

  it('offers unban for a banned writer, clear for a reported item, no ban on an official one', async () => {
    const { calls } = await openPage([{ ...base, banned: true, reports: 1 }]);
    button('Feloldás').click();
    await flush();
    button('Rendben van').click();
    await flush();
    expect(calls).toEqual([
      { url: '/api/admin/forum/ban?kind=topic&id=1', method: 'DELETE', body: undefined },
      { url: '/api/admin/forum/clear', method: 'POST', body: { kind: 'topic', id: 1 } },
    ]);
    await openPage([{ ...base, official: true, nick: 'Kimacha', account: null }]);
    expect(buttons().map((b) => b.textContent)).toEqual(['Válasz', 'Törlés', 'Küldés']);
  });
});
