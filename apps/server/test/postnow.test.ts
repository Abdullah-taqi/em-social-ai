// MOCK: Instagram is a stand-in. This proves our whole path (upload, attach, approve, Post now, worker, result), not live Instagram.
import test, { after, before } from 'node:test'; import assert from 'node:assert/strict'; import type { FastifyInstance } from 'fastify'; import { randomUUID } from 'node:crypto'; import { execFileSync } from 'node:child_process'; import { mkdtempSync, readFileSync, rmSync } from 'node:fs'; import { tmpdir } from 'node:os'; import { join } from 'node:path';
import { buildApp } from '../src/app.ts'; import type { Config } from '../src/config.ts'; import { openDb, type Db } from '../src/db.ts'; import { sealToken, keyRingFromEnv } from '../src/tokens.ts'; import { makePublisher } from '../src/publisher.ts'; import { linkKey, mediaLink } from '../src/media.ts';
const env = { META_APP_ID: '1', META_APP_SECRET: 's', META_LOGIN_CONFIG_ID: '2', META_REDIRECT_URI: 'https://example.test/callback', META_GRAPH_VERSION: 'v1.0', TOKEN_ENCRYPTION_KEY: 'k'.repeat(40) };
const calls: { method: string; path: string; body?: any }[] = []; let n = 0;
const mockFetch = (async (url: URL, init: any) => { const p = url.pathname, method = init?.method ?? 'GET', body = init?.body ? JSON.parse(init.body) : undefined; calls.push({ method, path: p, body }); const reply = (b: any) => ({ ok: true, status: 200, json: async () => b }) as Response;
  if (p.endsWith('/content_publishing_limit')) return reply({ data: [{ quota_usage: 1, config: { quota_total: 50 } }] }); if (p.endsWith('/media') && method === 'POST') return reply({ id: 'c' + ++n }); if (p.endsWith('/media_publish')) return reply({ id: 'post-1' }); return reply({ status_code: 'FINISHED' }); }) as unknown as typeof fetch;
const dir = mkdtempSync(join(tmpdir(), 'em-pn-')); execFileSync('ffmpeg', ['-v', 'error', '-y', '-f', 'lavfi', '-i', 'testsrc=size=1080x1350', '-frames:v', '1', join(dir, 'a.jpg')]);
const cfg: Config = { mode: 'local', production: false, port: 0, dataDir: '', databaseUrl: process.env.TEST_DATABASE_URL, appUrl: 'https://app.example.test', localSecret: 'test' };
let app: FastifyInstance, off: FastifyInstance, db: Db, t1 = '', t2 = '', org = '', acc = '', kicked = 0; const lk = linkKey(env, cfg);
const pub = () => makePublisher({ db, env, fetchImpl: mockFetch, sleep: async () => {}, mediaUrl: async a => mediaLink(lk, cfg.appUrl, a.id, 3600)! });
const call = (t: string, method: string, url: string, payload?: any, headers: Record<string, string> = {}) => app.inject({ method: method as any, url, payload, headers: { authorization: 'Bearer ' + t, ...headers } });
before(async () => {
  db = await openDb(cfg); app = await buildApp(cfg, db, { rateLimit: 10000, env, fetchImpl: mockFetch, afterPostNow: () => { kicked++; } }); off = await buildApp(cfg, db, { rateLimit: 10000, env: {} });
  const su = async (e: string) => (await app.inject({ method: 'POST', url: '/api/local/signup', payload: { email: e, password: 'password-1', name: 'o' } })).json().token as string; t1 = await su('pn1@example.test'); t2 = await su('pn2@example.test'); for (const t of [t1, t2]) await call(t, 'GET', '/api/me');
  org = (await call(t1, 'POST', '/api/businesses', { name: 'PN', products: 'x', region: 'r', country: 'c', goal: 'sales' })).json().id; await db.asOwner(q => q(`update workspace_subscriptions set limits = limits || '{"instagram_accounts":100}'`)); /* MOCK setup: room for many accounts */
  const conn = randomUUID(), sealed = sealToken('mock-token', conn, keyRingFromEnv(env)!);
  acc = randomUUID(); await db.asService(async q => { await q('insert into social_connections(id, organization_id, permissions) values ($1, $2, $3)', [conn, org, ['instagram_basic', 'instagram_content_publish', 'instagram_manage_insights']]);
    await q('insert into private.connection_credentials(connection_id, ciphertext, nonce, key_version) values ($1, $2, $3, $4)', [conn, sealed.ciphertext, sealed.nonce, sealed.key_version]);
    await q('insert into social_accounts(id, organization_id, connection_id, external_id, username) values ($1, $2, $3, $4, $5)', [acc, org, conn, 'ig-1', 'shop']); });
});
after(async () => { await app.close(); await off.close(); await db.close(); rmSync(dir, { recursive: true, force: true }); });
const post = async (format = 'image') => (await call(t1, 'POST', `/api/businesses/${org}/content`, { format, hook: 'Hello', caption: 'World', submit: true })).json().id as string;

test('the whole path: upload, attach, approve, Post now, worker posts it once', async () => {
  const up = await call(t1, 'POST', `/api/businesses/${org}/media?name=a.jpg&rights=1`, readFileSync(join(dir, 'a.jpg')), { 'content-type': 'application/octet-stream' }); assert.equal(up.statusCode, 200); const asset = up.json().id;
  const id = await post(); const go = (body: object) => call(t1, 'POST', `/api/content/${id}/post-now`, body);
  assert.equal((await go({ expected: 1, confirm: 'POST' })).statusCode, 400, 'no picture yet'); assert.equal((await call(t1, 'PUT', `/api/content/${id}/media`, { expected: 1, assets: [asset] })).statusCode, 200);
  const d = (await call(t1, 'GET', `/api/content/${id}`)).json(); assert.equal(d.accounts.length, 1); assert.equal(d.accounts[0].username, 'shop');
  assert.equal((await go({ expected: 2, confirm: 'POST' })).statusCode, 409, 'not approved yet'); assert.equal((await go({ expected: 2 })).statusCode, 400, 'the word POST is required'); assert.equal((await go({ expected: 2, confirm: 'yes' })).statusCode, 400);
  await call(t1, 'POST', '/api/content/approve', { items: [{ id, version: 2 }] }); assert.equal((await call(t1, 'GET', `/api/content/${id}`)).json().status, 'approved');
  assert.equal((await call(t2, 'POST', `/api/content/${id}/post-now`, { expected: 2, confirm: 'POST' })).statusCode, 404, 'another business cannot');
  assert.equal(calls.filter(c => c.path.endsWith('/media_publish')).length, 0, 'nothing sent before the button');
  assert.equal((await pub().tick()), 0, 'an approved post alone is never picked up by the worker');
  const r = await go({ expected: 2, confirm: 'POST' }); assert.equal(r.statusCode, 200); assert.equal(r.json().status, 'scheduled'); assert.equal(kicked, 1);
  assert.equal((await go({ expected: 2, confirm: 'POST' })).statusCode, 409, 'pressing twice does not queue twice');
  assert.equal(await pub().tick(), 1); const fin = (await call(t1, 'GET', `/api/content/${id}`)).json(); assert.equal(fin.status, 'published'); assert.ok(fin.published_at);
  const create = calls.find(c => c.path.endsWith('/media') && c.method === 'POST')!.body; assert.match(create.image_url, /^https:\/\/app\.example\.test\/m\/[0-9a-f-]+\?e=\d+&s=/); assert.match(create.caption, /Hello\n\nWorld/);
  await pub().tick(); assert.equal(calls.filter(c => c.path.endsWith('/media_publish')).length, 1, 'exactly one publish request');
});
test('a changed post must be approved again before it can be posted now', async () => {
  const asset = (await db.asService(q => q<{ id: string }>('select id from media_assets where organization_id = $1 limit 1', [org])))[0].id, id = await post();
  await call(t1, 'PUT', `/api/content/${id}/media`, { expected: 1, assets: [asset] }); await call(t1, 'POST', '/api/content/approve', { items: [{ id, version: 2 }] }); await call(t1, 'PUT', `/api/content/${id}`, { hook: 'Changed', caption: 'x', cta: '', hashtags: '', expected: 2 });
  assert.equal((await call(t1, 'POST', `/api/content/${id}/post-now`, { expected: 2, confirm: 'POST' })).statusCode, 409, 'the approved version is no longer the current one');
  assert.equal((await call(t1, 'POST', `/api/content/${id}/post-now`, { expected: 3, confirm: 'POST' })).statusCode, 409, 'and the new one is not approved');
});
test('posting stays off with a plain message when Instagram is not switched on', async () => {
  const r = await off.inject({ method: 'POST', url: `/api/content/${randomUUID()}/post-now`, payload: { expected: 1, confirm: 'POST' }, headers: { authorization: 'Bearer ' + t1 } }); assert.equal(r.statusCode, 503); assert.match(r.json().message, /not switched on/);
});
test('IG-7: scheduling links one approved post to one account and the worker posts it only at that time; it can be taken back', async () => {
  const asset = (await db.asService(q => q<{ id: string }>('select id from media_assets where organization_id = $1 limit 1', [org])))[0].id, id = await post();
  await call(t1, 'PUT', `/api/content/${id}/media`, { expected: 1, assets: [asset] });
  const at = (h: number) => new Date(Date.now() + h * 3600_000 + 5.5 * 3600_000).toISOString().slice(0, 16);   // the business time zone is India, 5.5 hours ahead
  const sch = (body: object) => call(t1, 'POST', `/api/content/${id}/schedule`, body);
  assert.equal((await sch({ expected: 2, when: at(3), confirm: 'SCHEDULE' })).statusCode, 409, 'not approved yet');
  await call(t1, 'POST', '/api/content/approve', { items: [{ id, version: 2 }] });
  assert.equal((await sch({ expected: 2, when: at(3) })).statusCode, 400, 'the word SCHEDULE is required');
  assert.equal((await sch({ expected: 2, when: at(-1), confirm: 'SCHEDULE' })).statusCode, 400, 'the past is refused');
  assert.equal((await sch({ expected: 2, when: at(24 * 120), confirm: 'SCHEDULE' })).statusCode, 400, 'too far ahead is refused');
  assert.equal((await call(t2, 'POST', `/api/content/${id}/schedule`, { expected: 2, when: at(3), confirm: 'SCHEDULE' })).statusCode, 404, 'another business cannot');
  assert.equal(await pub().tick(), 0, 'an approved post is never picked up on its own');
  const before = calls.filter(c => c.path.endsWith('/media_publish')).length;
  assert.equal((await sch({ expected: 2, when: at(3), confirm: 'SCHEDULE' })).json().status, 'scheduled');
  assert.equal(await pub().tick(), 0, 'not yet time: nothing is sent'); assert.equal(calls.filter(c => c.path.endsWith('/media_publish')).length, before);
  assert.equal((await sch({ expected: 2, when: at(4), confirm: 'SCHEDULE' })).statusCode, 409, 'scheduling twice does not double up');
  assert.equal((await call(t1, 'POST', `/api/content/${id}/unschedule`)).json().status, 'approved'); assert.equal(await pub().tick(), 0);
  assert.equal((await call(t1, 'GET', `/api/content/${id}`)).json().status, 'approved', 'taken back: still approved, no account link');
  assert.equal((await sch({ expected: 2, when: at(3), confirm: 'SCHEDULE' })).statusCode, 200, 'it can be scheduled again');
  await db.asService(q => q(`update content_items set scheduled_at = now() - interval '1 minute' where id = $1`, [id]));   // the time arrives
  assert.equal(await pub().tick(), 1); assert.equal((await call(t1, 'GET', `/api/content/${id}`)).json().status, 'published');
  assert.equal(calls.filter(c => c.path.endsWith('/media_publish')).length, before + 1, 'exactly one publish request');
  await pub().tick(); assert.equal(calls.filter(c => c.path.endsWith('/media_publish')).length, before + 1);
});
test('IG-7: a post that is more than an hour late is held for review, never posted late', async () => {
  const asset = (await db.asService(q => q<{ id: string }>('select id from media_assets where organization_id = $1 limit 1', [org])))[0].id, id = await post();
  await call(t1, 'PUT', `/api/content/${id}/media`, { expected: 1, assets: [asset] }); await call(t1, 'POST', '/api/content/approve', { items: [{ id, version: 2 }] });
  await call(t1, 'POST', `/api/content/${id}/schedule`, { expected: 2, when: new Date(Date.now() + 3 * 3600_000 + 5.5 * 3600_000).toISOString().slice(0, 16), confirm: 'SCHEDULE' });
  const before = calls.filter(c => c.path.endsWith('/media_publish')).length;
  await db.asService(q => q(`update content_items set scheduled_at = now() - interval '2 hours' where id = $1`, [id])); await pub().tick();
  const d = (await call(t1, 'GET', `/api/content/${id}`)).json(); assert.equal(d.status, 'needs_review'); assert.equal(d.attention_reason, 'missed_time'); assert.equal(calls.filter(c => c.path.endsWith('/media_publish')).length, before);
});
