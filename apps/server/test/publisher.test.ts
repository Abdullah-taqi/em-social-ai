// MOCK: Instagram is replaced by a stand-in. These tests prove OUR once-only posting logic, not live Instagram.
// The database is real PostgreSQL inside Node (PGlite).
import test, { after, before } from 'node:test'; import assert from 'node:assert/strict'; import type { FastifyInstance } from 'fastify'; import { randomUUID } from 'node:crypto';
import { buildApp } from '../src/app.ts'; import type { Config } from '../src/config.ts'; import { openDb, type Db } from '../src/db.ts'; import { sealToken, keyRingFromEnv } from '../src/tokens.ts'; import { makePublisher } from '../src/publisher.ts';
const TOKEN = 'mock-access-token-value', env = { META_APP_ID: '1', META_APP_SECRET: 's', META_LOGIN_CONFIG_ID: '2', META_REDIRECT_URI: 'https://example.test/callback', META_GRAPH_VERSION: 'v1.0', TOKEN_ENCRYPTION_KEY: 'k'.repeat(40) };
type Call = { method: string; path: string; body?: any }; const calls: Call[] = []; let publishMode: 'ok' | 'lost' | 'lost_but_posted' | 'rejected' | 'token' = 'ok', containerStatus = 'FINISHED', quotaUsed = 1, n = 0; const statusOf: Record<string, string> = {};
const mockFetch = (async (url: URL, init: any) => { const p = url.pathname, method = init?.method ?? 'GET', body = init?.body ? JSON.parse(init.body) : undefined; calls.push({ method, path: p, body });
  const reply = (b: any, status = 200) => ({ ok: status < 400, status, json: async () => b }) as Response;
  if (p.endsWith('/content_publishing_limit')) return reply({ data: [{ quota_usage: quotaUsed, config: { quota_total: 50 } }] });
  if (p.endsWith('/media') && method === 'POST') { if (publishMode === 'token') return reply({ error: { message: 'Invalid OAuth access token', code: 190 } }, 400); return reply({ id: 'c' + ++n }); }
  if (p.endsWith('/media_publish')) { if (publishMode === 'lost_but_posted') { statusOf[body.creation_id] = 'PUBLISHED'; throw new TypeError('network lost'); } if (publishMode === 'lost') throw new TypeError('network lost'); if (publishMode === 'rejected') return reply({ error: { message: 'Media not supported', code: 36000 } }, 400); return reply({ id: 'post-' + n }); }
  const c = p.split('/').pop()!; return reply({ status_code: statusOf[c] ?? containerStatus }); }) as unknown as typeof fetch;
const writes = () => calls.filter(c => c.method === 'POST' && (c.path.endsWith('/media') || c.path.endsWith('/media_publish'))), publishes = () => calls.filter(c => c.path.endsWith('/media_publish')).length;
let app: FastifyInstance, db: Db, token = ''; const cfg: Config = { mode: 'local', production: false, port: 0, dataDir: '', databaseUrl: process.env.TEST_DATABASE_URL, appUrl: 'http://app', localSecret: 'test' };
const ring = keyRingFromEnv(env)!, pub = () => makePublisher({ db, env, fetchImpl: mockFetch, sleep: async () => {}, mediaUrl: async a => 'https://media.example.test/' + a.storage_key });
const call = async (method: string, url: string, payload?: object) => (await app.inject({ method: method as any, url, payload, headers: { authorization: 'Bearer ' + token } })).json();
before(async () => { db = await openDb(cfg); app = await buildApp(cfg, db, { rateLimit: 10000, env, fetchImpl: mockFetch });
  token = (await app.inject({ method: 'POST', url: '/api/local/signup', payload: { email: 'o@example.test', password: 'password-1', name: 'o' } })).json().token; await call('GET', '/api/me'); });
after(async () => { await app.close(); await db.close(); });
const reset = () => { calls.length = 0; publishMode = 'ok'; containerStatus = 'FINISHED'; quotaUsed = 1; for (const k of Object.keys(statusOf)) delete statusOf[k]; };

/** A business with a connected account and one scheduled post due now. */
async function seed(format: string, media: ('image' | 'video')[], opts: { ago?: string; caption?: string; hashtags?: string[] } = {}) {
  const org = (await call('POST', '/api/businesses', { name: 'B' + Math.random(), products: 'x', region: 'r', country: 'c', goal: 'sales' })).id as string; await db.asOwner(q => q(`update workspace_subscriptions set limits = limits || '{"instagram_accounts":100}'`)); /* MOCK setup: room for many accounts */
  const conn = randomUUID(), acc = randomUUID(), item = randomUUID(), sealed = sealToken(TOKEN, conn, ring);
  await db.asService(async q => {
    await q('insert into social_connections(id, organization_id, permissions) values ($1, $2, $3)', [conn, org, ['instagram_basic', 'instagram_content_publish', 'instagram_manage_insights']]);
    await q('insert into private.connection_credentials(connection_id, ciphertext, nonce, key_version) values ($1, $2, $3, $4)', [conn, sealed.ciphertext, sealed.nonce, sealed.key_version]);
    await q('insert into social_accounts(id, organization_id, connection_id, external_id, username) values ($1, $2, $3, $4, $5)', [acc, org, conn, 'ig-' + acc, 'shop']);
    await q(`insert into content_items(id, organization_id, social_account_id, format, status, current_version, approved_version, scheduled_at) values ($1, $2, $3, $4, 'scheduled', 1, 1, now() - $5::interval)`, [item, org, acc, format, opts.ago ?? '1 minute']);
    await q('insert into content_versions(organization_id, content_item_id, version, hook, caption, cta, hashtags) values ($1, $2, 1, $3, $4, $5, $6)', [org, item, 'Hook', opts.caption ?? 'Body', 'Message us', opts.hashtags ?? ['brass']]);
    for (const [i, m] of media.entries()) { const a = randomUUID(); await q(`insert into media_assets(id, organization_id, purpose, media_type, storage_key, mime, bytes, sha256, status) values ($1, $2, 'rendered', $3, $4, $5, 10, $4, 'ready')`, [a, org, m, 'k/' + a, m === 'image' ? 'image/jpeg' : 'video/mp4']);
      await q(`insert into content_assets(organization_id, content_item_id, version, position, asset_id, role) values ($1, $2, 1, $3, $4, 'source')`, [org, item, i, a]); } });
  return { org, conn, acc, item };
}
const item = (id: string) => db.asService(q => q<any>('select status, attention_reason, external_post_id, approved_version from content_items where id = $1', [id])).then(r => r[0]);
const attempts = (id: string) => db.asService(q => q<any>('select state, error_code, container_id from publish_attempts where content_item_id = $1 order by started_at', [id]));

test('a photo post is sent once, recorded, and never sent again by later runs', async () => {
  reset(); const s = await seed('image', ['image']); const p = pub();
  assert.equal(await p.tick(), 1); const it = await item(s.item); assert.equal(it.status, 'published'); assert.ok(it.external_post_id);
  assert.deepEqual((await attempts(s.item)).map((a: any) => a.state), ['succeeded']);
  const create = writes()[0].body; assert.match(create.image_url, /^https:\/\/media\.example\.test\/k\//); assert.match(create.caption, /Hook\n\nBody\n\nMessage us\n\n#brass/);
  assert.equal(await p.tick(), 0); assert.equal(await p.tick(), 0); assert.equal(publishes(), 1, 'one publish request in total');
});
test('two workers running at the same moment still send one request', async () => {
  reset(); const s = await seed('image', ['image']); await Promise.all([pub().tick(), pub().tick()]); assert.equal(publishes(), 1); assert.equal((await item(s.item)).status, 'published'); assert.equal((await attempts(s.item)).length, 1);
});
test('carousel makes one container per picture, then one for the set; Reel sends the video; Story sends no caption', async () => {
  reset(); const c = await seed('carousel', ['image', 'image', 'image']); await pub().tick(); const w = writes().filter(x => x.path.endsWith('/media'));
  assert.equal(w.length, 4); assert.ok(w.slice(0, 3).every(x => x.body.is_carousel_item === true)); assert.equal(w[3].body.media_type, 'CAROUSEL'); assert.equal(w[3].body.children.length, 3); assert.equal((await item(c.item)).status, 'published');
  reset(); await seed('reel', ['video']); await pub().tick(); const r = writes()[0].body; assert.equal(r.media_type, 'REELS'); assert.match(r.video_url, /^https:\/\/media\.example\.test\//); assert.ok(r.caption);
  reset(); await seed('story', ['image']); await pub().tick(); const st = writes()[0].body; assert.equal(st.media_type, 'STORIES'); assert.equal(st.caption, undefined);
});
test('a lost answer is checked, reported as unknown, and never sent again', async () => {
  reset(); publishMode = 'lost'; const s = await seed('image', ['image']), p = pub(); await p.tick();
  const it = await item(s.item); assert.equal(it.status, 'needs_review'); assert.equal(it.attention_reason, 'result_unknown'); assert.deepEqual((await attempts(s.item)).map((a: any) => a.state), ['uncertain']);
  publishMode = 'ok'; await p.tick(); await p.tick(); assert.equal(publishes(), 1, 'no second send, even after the network is back');
});
test('if the lost answer turns out to be a success, it is recorded as posted', async () => {
  reset(); publishMode = 'lost_but_posted'; const s = await seed('image', ['image']); await pub().tick(); assert.equal((await item(s.item)).status, 'published'); assert.equal(publishes(), 1);
});
test('Instagram refusing a post marks it failed with a plain reason, and it is not retried', async () => {
  reset(); publishMode = 'rejected'; const s = await seed('image', ['image']), p = pub(); await p.tick(); const it = await item(s.item); assert.equal(it.status, 'failed'); assert.equal(it.attention_reason, 'meta_rejected'); assert.equal((await attempts(s.item))[0].state, 'failed');
  await p.tick(); assert.equal(publishes(), 1);
});
test('lost access pauses the account, holds the post, and asks for a reconnect', async () => {
  reset(); publishMode = 'token'; const s = await seed('image', ['image']); await pub().tick();
  assert.equal((await item(s.item)).attention_reason, 'account_problem'); assert.equal((await db.asService(q => q<any>('select status from social_accounts where id = $1', [s.acc])))[0].status, 'needs_reconnect');
  assert.equal((await db.asService(q => q<any>('select status from social_connections where id = $1', [s.conn])))[0].status, 'needs_reconnect'); assert.equal(publishes(), 0);
});
test('nothing is sent when media is missing, the daily limit is reached, the post is long overdue, or the business is paused', async () => {
  reset(); const a = await seed('image', []); await pub().tick(); assert.equal((await item(a.item)).attention_reason, 'missing_media');
  const b = await seed('image', ['image']); quotaUsed = 50; await pub().tick(); assert.equal((await item(b.item)).attention_reason, 'daily_limit'); quotaUsed = 1;
  const c = await seed('image', ['image'], { ago: '3 hours' }); await pub().tick(); assert.equal((await item(c.item)).attention_reason, 'missed_time');
  const d = await seed('image', ['image']); await db.asService(q => q('update organizations set publishing_paused = true where id = $1', [d.org])); await pub().tick(); assert.equal((await item(d.item)).status, 'scheduled');
  const e = await seed('image', ['image'], { caption: 'x'.repeat(2300) }); await pub().tick(); assert.equal((await item(e.item)).attention_reason, 'caption_too_long');
  assert.equal(publishes(), 0, 'none of these sent a publish request');
});
test('after a crash: nothing-sent attempts are retried, an attempt already sent is only checked, never repeated', async () => {
  reset(); const a = await seed('image', ['image']), b = await seed('image', ['image']), c = await seed('image', ['image']);
  for (const [s, state, cid] of [[a, 'container_created', 'old1'], [b, 'publish_sent', 'old2'], [c, 'publish_sent', 'old3']] as const) await db.asService(async q => { await q(`insert into publish_attempts(organization_id, content_item_id, state, container_id, updated_at) values ($1, $2, $3, $4, now() - interval '30 minutes')`, [s.org, s.item, state, cid]); await q(`update content_items set status = 'publishing' where id = $1`, [s.item]); });
  statusOf.old2 = 'PUBLISHED'; statusOf.old3 = 'FINISHED'; await pub().recover();
  assert.equal((await item(a.item)).status, 'scheduled'); assert.equal((await item(b.item)).status, 'published'); const u = await item(c.item); assert.equal(u.status, 'needs_review'); assert.equal(u.attention_reason, 'result_unknown');
  assert.equal(publishes(), 0, 'recovery never sends a publish request'); await pub().tick(); assert.equal(publishes(), 1, 'only the post that was never sent goes out now'); assert.equal((await item(a.item)).status, 'published');
});
test('the worker stays off, doing nothing, without the Instagram settings', async () => {
  const off = makePublisher({ db, env: {}, fetchImpl: mockFetch }); reset(); assert.equal(off.enabled, false); assert.equal(await off.tick(), 0); assert.equal(calls.length, 0);
});
