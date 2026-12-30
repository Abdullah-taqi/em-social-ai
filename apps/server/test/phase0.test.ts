// MOCK: Meta is replaced by a stand-in. These tests prove our page logic only, not live Instagram.
import test from 'node:test'; import assert from 'node:assert/strict';
import Fastify from 'fastify';
import { phase0Routes } from '../src/phase0.ts';

const KEY = 'k'.repeat(30), SECRET = 'mock-app-secret-value', TOKEN = 'mock-access-token-value';
const env = { PHASE0_KEY: KEY, META_APP_ID: '1', META_APP_SECRET: SECRET, META_LOGIN_CONFIG_ID: '2', META_REDIRECT_URI: 'https://example.test/callback', META_GRAPH_VERSION: 'v1.0' };
const calls: { method: string; path: string }[] = [], posts: any[] = [];
let publishes = 0, publishAnswer: 'ok' | 'lost' = 'ok';
const mockFetch = (async (url: URL, init: any) => {
  calls.push({ method: init?.method ?? 'GET', path: url.pathname });
  const body = url.pathname.endsWith('/oauth/access_token') ? { access_token: TOKEN, expires_in: 5000 }
    : url.pathname.endsWith('/me/permissions') ? { data: ['instagram_basic', 'instagram_content_publish', 'instagram_manage_insights'].map(permission => ({ permission, status: 'granted' })) }
    : url.pathname.endsWith('/me/assigned_instagram_accounts') ? { data: [{ id: '17', username: 'test.account' }] }
    : url.pathname.endsWith('/me') ? { client_business_id: '999' }
    : url.pathname.endsWith('/content_publishing_limit') ? { data: [{ quota_usage: 1, config: { quota_total: 50 } }] }
    : url.pathname.endsWith('/17/media') && init?.method === 'POST' ? (posts.push(JSON.parse(init.body)), { id: 'c1' })
    : url.pathname.endsWith('/17/media_publish') ? (publishes++, publishAnswer === 'lost' ? null : { id: 'p1' })
    : url.pathname.endsWith('/c1') ? { status_code: 'FINISHED' }
    : url.pathname.endsWith('/media') ? { data: [{ id: 'm1', media_type: 'IMAGE', timestamp: '2026-12-01T00:00:00+0000' }] } : { error: { message: 'unexpected ' + url.pathname } };
  if (body === null) throw new TypeError('network lost');
  return { ok: !('error' in body), status: 'error' in body ? 400 : 200, json: async () => body } as Response;
}) as unknown as typeof fetch;

async function build(e: Record<string, string | undefined>) { const app = Fastify(); const on = await phase0Routes(app, e, mockFetch, async () => {}); return { app, on }; }
const form = (key: string) => ({ method: 'POST' as const, url: '/phase0/start', headers: { 'content-type': 'application/x-www-form-urlencoded' }, payload: 'key=' + encodeURIComponent(key) });
const stateOf = (html: string) => new URL(html.match(/href="([^"]+)"/)![1].replaceAll('&amp;', '&')).searchParams.get('state')!;

test('off unless the test key and every Meta setting are present', async () => {
  for (const drop of [...Object.keys(env), 'short']) {
    const e: Record<string, string | undefined> = { ...env }; if (drop === 'short') e.PHASE0_KEY = 'tooshort'; else delete e[drop];
    const { app, on } = await build(e); assert.equal(on, false); assert.equal((await app.inject('/phase0')).statusCode, 404); assert.equal((await app.inject('/callback')).statusCode, 404); await app.close();
  }
});
test('wrong key is refused and starts nothing', async () => {
  const { app } = await build(env); assert.equal((await app.inject(form('wrong'))).statusCode, 403);
  assert.equal((await app.inject('/callback?code=x&state=y')).statusCode, 400); await app.close();
});
test('connect: posts nothing, shows no secret or token, link works once, wrong state refused', async () => {
  calls.length = 0; const { app } = await build(env);
  const start = await app.inject(form(KEY)); assert.equal(start.statusCode, 200); const state = stateOf(start.body);
  assert.equal((await app.inject('/callback?code=c&state=wrong')).statusCode, 400);   // wrong state also burns the attempt
  assert.equal((await app.inject(`/callback?code=c&state=${state}`)).statusCode, 400);
  const ok = await app.inject(form(KEY)); const s2 = stateOf(ok.body);
  const done = await app.inject(`/callback?code=c&state=${s2}`);
  assert.equal(done.statusCode, 200); assert.match(done.body, /@test\.account/); assert.match(done.body, /Missing: none/); assert.match(done.body, /1 of 50 used/);
  for (const secret of [TOKEN, SECRET, KEY]) assert.ok(!done.body.includes(secret) && !start.body.includes(secret));
  assert.equal((await app.inject(`/callback?code=c&state=${s2}`)).statusCode, 400);   // single use
  assert.ok(calls.every(c => c.method === 'GET' || c.path.endsWith('/oauth/access_token')), 'no write request to Meta');
  assert.ok(!calls.some(c => /media_publish|\/media$/.test(c.path) && c.method === 'POST')); await app.close();
});

const story = (f: Record<string, string>) => ({ method: 'POST' as const, url: '/phase0/post', headers: { 'content-type': 'application/x-www-form-urlencoded' }, payload: new URLSearchParams(f).toString() });
const sidOf = (html: string) => html.match(/name="sid" value="([^"]+)"/)![1];
async function connected(app: any) { const st = stateOf((await app.inject(form(KEY))).body); return (await app.inject(`/callback?code=c&state=${st}`)).body as string; }

test('test Story: needs key, the word POST and a live button; posts once; never shows secrets', async () => {
  posts.length = 0; publishes = 0; publishAnswer = 'ok'; const { app } = await build(env);
  const page1 = await connected(app); const sid = sidOf(page1); assert.equal(publishes, 0, 'connecting posts nothing');
  assert.equal((await app.inject(story({ sid, kind: 'story', key: 'wrong', confirm: 'POST' }))).statusCode, 403);
  assert.equal((await app.inject(story({ sid, kind: 'story', key: KEY, confirm: 'post' }))).statusCode, 400);
  assert.equal(posts.length + publishes, 0, 'refused requests sent nothing to Instagram');
  const ok = await app.inject(story({ sid, kind: 'story', key: KEY, confirm: 'POST' }));
  assert.equal(ok.statusCode, 200); assert.match(ok.body, /Story posted/);
  assert.equal(posts.length, 1); const { appsecret_proof, ...sent } = posts[0]; assert.ok(appsecret_proof); assert.deepEqual(sent, { media_type: 'STORIES', image_url: 'https://example.test/phase0/test-story.jpg' }); assert.equal(publishes, 1);
  for (const secret of [TOKEN, SECRET, KEY]) assert.ok(!ok.body.includes(secret) && !page1.includes(secret));
  assert.equal((await app.inject(story({ sid, kind: 'story', key: KEY, confirm: 'POST' }))).statusCode, 400);   // second press does nothing
  assert.equal(publishes, 1); await app.close();
});
test('test Story: a lost answer is reported as unknown, never resent', async () => {
  posts.length = 0; publishes = 0; publishAnswer = 'lost'; const { app } = await build(env);
  const sid = sidOf(await connected(app)); const res = await app.inject(story({ sid, kind: 'story', key: KEY, confirm: 'POST' }));
  assert.match(res.body, /Do not press the button again|Do not retry|Result unknown/i); assert.equal(publishes, 1, 'publish was sent exactly once');
  assert.equal((await app.inject(story({ sid, kind: 'story', key: KEY, confirm: 'POST' }))).statusCode, 400); assert.equal(publishes, 1); publishAnswer = 'ok'; await app.close();
});
test('the test files are served for Instagram to fetch', async () => {
  const { app } = await build(env);
  for (const [n, type] of [['test-story.jpg', 'image/jpeg'], ['test-feed-1.jpg', 'image/jpeg'], ['test-feed-2.jpg', 'image/jpeg'], ['test-reel.mp4', 'video/mp4']]) {
    const r = await app.inject('/phase0/' + n); assert.equal(r.statusCode, 200); assert.equal(r.headers['content-type'], type); assert.ok(r.rawPayload.length > 1000);
  } await app.close();
});
const strip = (o: any) => { const { appsecret_proof, ...r } = o; return r; };
test('feed photo, carousel and Reel each send the right request, once, with a test caption', async () => {
  const U = 'https://example.test/phase0/';
  for (const [kind, want] of [
    ['photo', [{ image_url: U + 'test-feed-1.jpg', caption: /Test post/ }]],
    ['carousel', [{ image_url: U + 'test-feed-1.jpg', is_carousel_item: true }, { image_url: U + 'test-feed-2.jpg', is_carousel_item: true }, { media_type: 'CAROUSEL', children: ['c1', 'c1'], caption: /Test post/ }]],
    ['reel', [{ media_type: 'REELS', video_url: U + 'test-reel.mp4', caption: /Test post/ }]],
  ] as [string, any[]][]) {
    posts.length = 0; publishes = 0; publishAnswer = 'ok'; const { app } = await build(env); const sid = sidOf(await connected(app));
    const res = await app.inject(story({ sid, kind, key: KEY, confirm: 'POST' })); assert.equal(res.statusCode, 200, kind); assert.match(res.body, /delete it by hand/);
    assert.equal(posts.length, want.length, kind); assert.equal(publishes, 1, kind);
    want.forEach((w, i) => { const got = strip(posts[i]); for (const [k, v] of Object.entries(w)) v instanceof RegExp ? assert.match(got[k], v) : assert.deepEqual(got[k], v); });
    assert.equal((await app.inject(story({ sid, kind, key: KEY, confirm: 'POST' }))).statusCode, 400); assert.equal(publishes, 1);
    await app.close();
  }
});
test('no kind chosen: refused, nothing sent', async () => {
  posts.length = 0; publishes = 0; const { app } = await build(env); const sid = sidOf(await connected(app));
  assert.equal((await app.inject(story({ sid, kind: 'delete', key: KEY, confirm: 'POST' }))).statusCode, 400); assert.equal(posts.length + publishes, 0); await app.close();
});
