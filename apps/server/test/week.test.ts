// MOCK: Instagram is a stand-in. This proves our own path (plan, drafts, approval, scheduling), not live Instagram.
import test, { after, before } from 'node:test'; import assert from 'node:assert/strict'; import type { FastifyInstance } from 'fastify'; import { randomUUID } from 'node:crypto'; import { execFileSync } from 'node:child_process'; import { mkdtempSync, readFileSync, rmSync } from 'node:fs'; import { tmpdir } from 'node:os'; import { join } from 'node:path';
import { buildApp } from '../src/app.ts'; import type { Config } from '../src/config.ts'; import { openDb, type Db } from '../src/db.ts'; import { sealToken, keyRingFromEnv } from '../src/tokens.ts'; import { planSlots, nextMonday } from '../src/week.ts';
const env = { META_APP_ID: '1', META_APP_SECRET: 's', META_LOGIN_CONFIG_ID: '2', META_REDIRECT_URI: 'https://example.test/callback', META_GRAPH_VERSION: 'v1.0', TOKEN_ENCRYPTION_KEY: 'k'.repeat(40) };
const dir = mkdtempSync(join(tmpdir(), 'em-wk-')); execFileSync('ffmpeg', ['-v', 'error', '-y', '-f', 'lavfi', '-i', 'testsrc=size=1080x1350', '-frames:v', '1', join(dir, 'a.jpg')]);
const cfg: Config = { mode: 'local', production: false, port: 0, dataDir: '', databaseUrl: process.env.TEST_DATABASE_URL, appUrl: 'https://app.example.test', localSecret: 'test' };
let app: FastifyInstance, db: Db, t1 = '', t2 = '', org = '', org2 = '', acc = '';
const call = (t: string, method: string, url: string, payload?: any, headers: Record<string, string> = {}) => app.inject({ method: method as any, url, payload, headers: { authorization: 'Bearer ' + t, ...headers } });
before(async () => {
  db = await openDb(cfg); app = await buildApp(cfg, db, { rateLimit: 10000, env });
  const su = async (e: string) => (await app.inject({ method: 'POST', url: '/api/local/signup', payload: { email: e, password: 'password-1', name: 'o' } })).json().token as string; t1 = await su('wk1@example.test'); t2 = await su('wk2@example.test'); for (const t of [t1, t2]) await call(t, 'GET', '/api/me');
  const mk = async (t: string) => (await call(t, 'POST', '/api/businesses', { name: 'WK', products: 'Brass bowls made by hand. Sent worldwide.', region: 'r', country: 'c', goal: 'sales', timezone: 'Asia/Kolkata' })).json().id as string; org = await mk(t1); org2 = await mk(t2);
  await db.asOwner(q => q(`update workspace_subscriptions set limits = limits || '{"instagram_accounts":100}'`));
  const conn = randomUUID(), sealed = sealToken('mock-token', conn, keyRingFromEnv(env)!); acc = randomUUID();
  await db.asService(async q => { await q('insert into social_connections(id, organization_id, permissions) values ($1, $2, $3)', [conn, org, ['instagram_basic', 'instagram_content_publish', 'instagram_manage_insights']]);
    await q('insert into private.connection_credentials(connection_id, ciphertext, nonce, key_version) values ($1, $2, $3, $4)', [conn, sealed.ciphertext, sealed.nonce, sealed.key_version]);
    await q('insert into social_accounts(id, organization_id, connection_id, external_id, username) values ($1, $2, $3, $4, $5)', [acc, org, conn, 'ig-w', 'wkshop']); });
});
after(async () => { await app.close(); await db.close(); rmSync(dir, { recursive: true, force: true }); });

test('WK-16: the plan is spread over the coming Monday to Sunday, never in the past, and Reels wait for a video', () => {
  assert.equal(nextMonday('2027-01-02'), '2027-01-04'); assert.equal(nextMonday('2027-01-04'), '2027-01-11'); assert.equal(nextMonday('2027-01-03'), '2027-01-04');
  const now = Date.parse('2027-01-02T06:00:00Z'), a = planSlots('2027-01-04', { feed: 3, reels: 2, stories: 5, days: [1, 2, 3, 5, 6] }, true, 'Asia/Kolkata', now);
  assert.equal(a.slots.filter(s => s.format === 'image').length, 3); assert.equal(a.slots.filter(s => s.format === 'reel').length, 2); assert.equal(a.slots.filter(s => s.format === 'story').length, 5); assert.ok(!a.noVideo);
  assert.ok(a.slots.every(s => s.date >= '2027-01-04' && s.date <= '2027-01-10'), 'inside the week'); assert.ok(a.slots.every(s => ['2027-01-04', '2027-01-05', '2027-01-06', '2027-01-08', '2027-01-09'].includes(s.date)), 'only the chosen days');
  const b = planSlots('2027-01-04', { feed: 1, reels: 2, stories: 0, days: [1] }, false, 'Asia/Kolkata', now); assert.ok(b.noVideo && b.slots.length === 1, 'no video, no Reels');
  const c = planSlots('2027-01-04', { feed: 1, stories: 0, reels: 0, days: [1] }, true, 'Asia/Kolkata', Date.parse('2027-01-04T20:00:00Z')); assert.equal(c.slots.length, 0, 'a time that has passed is not made');
});
test('WK-16, WK-17: one tap makes the week; one review approves and schedules it; nothing posts by itself', async () => {
  const bad = await call(t1, 'POST', `/api/businesses/${org}/week`); assert.equal(bad.statusCode, 400, 'no plan yet'); assert.match(bad.json().message ?? bad.json().error ?? '', /plan/i);
  assert.equal((await call(t1, 'PUT', `/api/businesses/${org}/plan`, { strategy: 'recommended', feed: 3, reels: 0, stories: 2, days: [1, 2, 3, 5, 6], review_weekday: 0, review_hour: 18 })).statusCode, 200);
  assert.equal((await call(t1, 'POST', `/api/businesses/${org}/week`)).statusCode, 400, 'no photo yet');
  assert.equal((await call(t1, 'POST', `/api/businesses/${org}/media?name=a.jpg&rights=1`, readFileSync(join(dir, 'a.jpg')), { 'content-type': 'application/octet-stream' })).statusCode, 200);
  assert.equal((await call(t2, 'POST', `/api/businesses/${org}/week`)).statusCode, 404, 'another business cannot make it'); assert.equal((await call(t2, 'GET', `/api/businesses/${org}/week`)).statusCode, 404);
  const r = await call(t1, 'POST', `/api/businesses/${org}/week`); assert.equal(r.statusCode, 200, r.body); assert.equal(r.json().made, 8); assert.ok(r.json().no_video, 'the recommended plan has Reels, but there is no video yet, so none are made'); assert.equal((await call(t1, 'POST', `/api/businesses/${org}/week`)).statusCode, 409, 'the same week is made once');
  const w = (await call(t1, 'GET', `/api/businesses/${org}/week`)).json(); assert.equal(w.cycle.items.length, 8); assert.equal(w.account.username, 'wkshop');
  assert.ok(w.cycle.items.every((i: any) => i.status === 'pending_approval' && i.scheduled_at && i.current_version === 2), 'every item waits for approval, with its picture attached');
  assert.ok(w.cycle.items.filter((i: any) => i.format === 'image').every((i: any) => /^Brass bowls made by hand\.$/.test(i.caption)), "words come from the customer's own summary");
  assert.ok(w.cycle.items.every((i: any) => i.format === 'story' || i.thumb), 'pictures are shown');
  const rows = await db.asService(q => q('select social_account_id, status from content_items where organization_id = $1', [org])); assert.ok(rows.every(x => x.social_account_id === null), 'no post is linked to an account before approval');
  assert.equal((await call(t2, 'POST', `/api/businesses/${org2}/week/approve`, { cycle: w.cycle.id, items: [{ id: w.cycle.items[0].id, version: 2 }] })).statusCode, 404, "another business's week");
  const ap = await call(t1, 'POST', `/api/businesses/${org}/week/approve`, { cycle: w.cycle.id, items: w.cycle.items.slice(0, 3).map((i: any) => ({ id: i.id, version: i.current_version })) }); assert.equal(ap.statusCode, 200, ap.body);
  assert.equal(ap.json().approved, 3); assert.equal(ap.json().scheduled, 3); assert.equal(ap.json().waiting.length, 0);
  const after2 = (await call(t1, 'GET', `/api/businesses/${org}/week`)).json().cycle.items; assert.equal(after2.filter((i: any) => i.status === 'scheduled').length, 3); assert.equal(after2.filter((i: any) => i.status === 'pending_approval').length, 5, 'the rest still wait');
  const stale = await call(t1, 'POST', `/api/businesses/${org}/week/approve`, { cycle: w.cycle.id, items: [{ id: after2.find((i: any) => i.status === 'pending_approval').id, version: 1 }] }); assert.equal(stale.json().approved, 0, 'an old version cannot be approved');
});
