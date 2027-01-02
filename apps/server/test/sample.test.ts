// UX-17: the sample business fills the screens with made-up activity, cannot publish, shows no results, and can be deleted.
import test, { after, before } from 'node:test'; import assert from 'node:assert/strict'; import type { FastifyInstance } from 'fastify';
import { buildApp } from '../src/app.ts'; import type { Config } from '../src/config.ts'; import { openDb, type Db } from '../src/db.ts';
const cfg: Config = { mode: 'local', production: false, port: 0, dataDir: '', databaseUrl: process.env.TEST_DATABASE_URL, appUrl: 'https://app.example.test', localSecret: 'test' };
let app: FastifyInstance, db: Db, amy: string, bob: string;
const call = (t: string, method: string, url: string, payload?: any) => app.inject({ method: method as any, url, payload, headers: { authorization: 'Bearer ' + t } });
before(async () => { db = await openDb(cfg); app = await buildApp(cfg, db, { rateLimit: 10000, ai: null });
  const su = async (e: string) => (await app.inject({ method: 'POST', url: '/api/local/signup', payload: { email: e, password: 'password-1', name: 'o' } })).json().token as string;
  amy = await su('sm1@example.test'); bob = await su('sm2@example.test'); for (const t of [amy, bob]) await call(t, 'GET', '/api/me');
  await db.asOwner(async q => { await q(`insert into platform_admins(user_id) select id from auth.users where email = 'sm1@example.test'`); });   // only a Super Admin can make a sample

  await call(amy, 'POST', '/api/businesses', { name: 'Real Co', products: 'x', region: 'r', country: 'c', goal: 'sales' }); });
test('a normal customer cannot make a sample business', async () => { assert.equal((await call(bob, 'POST', '/api/sample')).statusCode, 404); });
after(async () => { await app.close(); await db.close(); });
test('UX-17: one click makes a marked sample business with posts in every state, photos, a plan and learned likes', async () => {
  const r = await call(amy, 'POST', '/api/sample'); assert.equal(r.statusCode, 200); const o = r.json().id as string;
  const b = (await call(amy, 'GET', `/api/businesses/${o}`)).json(); assert.equal(b.is_demo, true); assert.equal(b.name, 'Sample Brass Studio'); assert.equal(b.published, 14); assert.equal(b.scheduled, 4); assert.equal(b.waiting, 3); assert.equal(b.photos, 8); assert.equal(b.plan_saved, true); assert.equal(b.connected, 1);
  const all = (await call(amy, 'GET', `/api/businesses/${o}/content?filter=all`)).json(); const st = (s: string) => all.filter((c: any) => c.status === s).length; assert.ok(st('published') >= 14 && st('rejected') === 2 && st('needs_review') === 1 && st('draft') === 1);
  assert.ok(all.filter((c: any) => c.thumb).length >= 10 && all.filter((c: any) => c.thumb).every((c: any) => c.thumb.media_type === 'image' && /^\/m\//.test(c.thumb.url)), 'the post list carries the first picture of each post');
  const taste = (await call(amy, 'GET', `/api/businesses/${o}/taste`)).json().items; assert.ok(taste.length > 0, 'the approvals and skips taught something');
  assert.equal((await call(amy, 'POST', '/api/sample')).statusCode, 409, 'only one sample business at a time');
  const me = (await call(amy, 'GET', '/api/me')).json(); assert.equal(me.businesses.filter((x: any) => x.is_demo).length, 1);
  assert.equal((await call(bob, 'POST', `/api/businesses/${o}/sample/delete`)).statusCode, 404, 'another business cannot delete it');
  assert.equal((await call(amy, 'POST', `/api/businesses/${(me.businesses.find((x: any) => !x.is_demo)).id}/sample/delete`)).statusCode, 404, 'a real business can never be deleted this way');
  (globalThis as any).sampleOrg = o; });
test('UX-17: the sample business can never publish, even when a post is due', async () => {
  const o = (globalThis as any).sampleOrg as string;
  await db.asService(async q => { await q(`update content_items set scheduled_at = now() - interval '1 minute' where organization_id = $1 and status = 'scheduled'`, [o]);
    const due = await q<{ item_id: string }>('select item_id from private.claim_due(50)'); assert.equal(due.length, 0, 'nothing is claimed'); });
  await assert.rejects(() => db.asService(q => q(`update content_items set status = 'publishing' where organization_id = $1 and status = 'scheduled'`, [o])), /sample business|rolled back/);
});
test('UX-17: the sample business can be deleted, and then made again', async () => {
  const o = (globalThis as any).sampleOrg as string; assert.equal((await call(amy, 'POST', `/api/businesses/${o}/sample/delete`)).statusCode, 200);
  assert.equal((await call(amy, 'GET', `/api/businesses/${o}`)).statusCode, 404); assert.equal((await call(amy, 'POST', '/api/sample')).statusCode, 200); });
