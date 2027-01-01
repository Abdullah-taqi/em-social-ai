// Real PostgreSQL rules running inside Node (PGlite). Sign-in is the local stand-in, not Supabase. Nothing here touches Instagram.
import test, { after, before } from 'node:test'; import assert from 'node:assert/strict'; import type { FastifyInstance } from 'fastify';
import { buildApp } from '../src/app.ts'; import type { Config } from '../src/config.ts'; import { openDb, type Db } from '../src/db.ts';
let app: FastifyInstance, db: Db; const T: Record<string, string> = {}; let biz = '', rivalBiz = '';
const cfg: Config = { mode: 'local', production: false, port: 0, dataDir: '', databaseUrl: process.env.TEST_DATABASE_URL, appUrl: 'http://app', localSecret: 'test' };
const call = async (who: string, method: string, url: string, payload?: object) => { const r = await app.inject({ method: method as any, url, payload, headers: { authorization: 'Bearer ' + T[who] } }); return { status: r.statusCode, body: r.json() }; };
const business = (name: string) => ({ name, products: 'Brass items', region: 'Roorkee', country: 'India', goal: 'wholesale' });
const future = (days: number, time = '10:30') => { const d = new Date(Date.now() + days * 86400_000 + 5.5 * 3600_000); return `${d.toISOString().slice(0, 10)}T${time}`; };   // a business-local time (Asia/Kolkata) in the future
const post = (extra: object = {}) => ({ format: 'image', hook: 'New arrivals', caption: 'Solid brass compass, made by hand.', cta: 'Message us', hashtags: '#brass, nautical  #Handmade', ...extra });
before(async () => { db = await openDb(cfg); app = await buildApp(cfg, db, { rateLimit: 10000 });
  for (const n of ['owner', 'rival']) { const r = await app.inject({ method: 'POST', url: '/api/local/signup', payload: { email: n + '@example.test', password: 'password-1', name: n } }); T[n] = r.json().token; assert.equal((await call(n, 'GET', '/api/me')).status, 200); }
  biz = (await call('owner', 'POST', '/api/businesses', business('Tajdaar'))).body.id; rivalBiz = (await call('rival', 'POST', '/api/businesses', business('Rival'))).body.id; });
after(async () => { await app.close(); await db.close(); });

test('a post is created from the business\'s local time, hashtags are tidied, and it waits for approval', async () => {
  const c = await call('owner', 'POST', `/api/businesses/${biz}/content`, post({ when: future(3), submit: true })); assert.equal(c.status, 200);
  const g = await call('owner', 'GET', `/api/content/${c.body.id}`); assert.equal(g.status, 200);
  assert.equal(g.body.status, 'pending_approval'); assert.deepEqual(g.body.hashtags, ['brass', 'nautical', 'Handmade']);
  assert.equal(g.body.timezone, 'Asia/Kolkata'); assert.equal(new Date(g.body.scheduled_at).toISOString().slice(11, 16), '05:00', '10:30 in India is 05:00 UTC');
  const list = await call('owner', 'GET', `/api/businesses/${biz}/content`); assert.ok(list.body.some((x: any) => x.id === c.body.id));
});
test('approval covers exactly the version that was shown; an edited post is skipped, then approved after review', async () => {
  const id = (await call('owner', 'POST', `/api/businesses/${biz}/content`, post({ when: future(4), submit: true }))).body.id;
  const edited = await call('owner', 'PUT', `/api/content/${id}`, { hook: 'Changed', caption: 'New words', cta: '', hashtags: '', expected: 1 }); assert.equal(edited.body.version, 2);
  assert.equal((await call('owner', 'GET', `/api/businesses/${biz}`)).body.has_approved, false, 'nothing approved yet: the Home step stays open');
  { const d = (await call('owner', 'GET', `/api/businesses/${biz}`)).body, l = await call('owner', 'GET', '/api/businesses'); assert.equal(l.status, 200, 'the All Businesses list loads'); assert.ok(l.body.some((x: any) => x.id === biz)); assert.equal(typeof d.scheduled, 'number'); assert.equal(typeof d.published, 'number'); }
  const stale = await call('owner', 'POST', '/api/content/approve', { items: [{ id, version: 1 }] }); assert.deepEqual(stale.body, { approved: [], skipped: 1 });
  assert.equal((await call('owner', 'GET', `/api/content/${id}`)).body.status, 'pending_approval');
  const ok = await call('owner', 'POST', '/api/content/approve', { items: [{ id, version: 2 }] }); assert.deepEqual(ok.body, { approved: [id], skipped: 0 });
  assert.equal((await call('owner', 'GET', `/api/businesses/${biz}`)).body.has_approved, true, 'the Home step is done after the first approval');
  const g = (await call('owner', 'GET', `/api/content/${id}`)).body; assert.equal(g.status, 'approved'); assert.equal(g.approved_version, 2); assert.ok(g.history.some((h: any) => h.action === 'approved'));
  const again = await call('owner', 'PUT', `/api/content/${id}`, { hook: 'x', caption: 'y', cta: '', hashtags: '', expected: 1 }); assert.equal(again.status, 409);   // someone else's older view
  assert.equal((await call('owner', 'PUT', `/api/content/${id}`, { hook: 'x', caption: 'y', cta: '', hashtags: '', expected: 2 })).body.version, 3);
  assert.equal((await call('owner', 'GET', `/api/content/${id}`)).body.status, 'pending_approval', 'editing withdraws approval');
});
test('reject records the reason; the post can be changed and sent again; only drafts and unused posts can be deleted', async () => {
  const id = (await call('owner', 'POST', `/api/businesses/${biz}/content`, post({ when: future(5), submit: true }))).body.id;
  assert.equal((await call('owner', 'POST', `/api/content/${id}/reject`, { reason: 'poor_caption', note: 'Too long' })).status, 200);
  const g = (await call('owner', 'GET', `/api/content/${id}`)).body; assert.equal(g.status, 'rejected'); assert.equal(g.history[0].reason, 'poor_caption');
  assert.equal((await call('owner', 'POST', `/api/content/${id}/reject`, { reason: 'made-up' })).status, 400);
  assert.equal((await call('owner', 'PUT', `/api/content/${id}`, { hook: 'Better', caption: 'Shorter', cta: '', hashtags: '', expected: 1 })).status, 200);
  assert.equal((await call('owner', 'GET', `/api/content/${id}`)).body.status, 'pending_approval');
  assert.equal((await call('owner', 'DELETE', `/api/content/${id}`)).status, 409, 'waiting posts are not deleted, only rejected or draft ones');
  const d = (await call('owner', 'POST', `/api/businesses/${biz}/content`, post())).body.id; assert.equal((await call('owner', 'GET', `/api/content/${d}`)).body.status, 'draft');
  assert.equal((await call('owner', 'POST', `/api/content/${d}/submit`)).status, 200); assert.equal((await call('owner', 'POST', `/api/content/${d}/submit`)).status, 409);
  const e = (await call('owner', 'POST', `/api/businesses/${biz}/content`, post())).body.id; assert.equal((await call('owner', 'DELETE', `/api/content/${e}`)).status, 200); assert.equal((await call('owner', 'GET', `/api/content/${e}`)).status, 404);
});
test('moving the time keeps approval; a past time and empty or oversized text are refused in plain words', async () => {
  const id = (await call('owner', 'POST', `/api/businesses/${biz}/content`, post({ when: future(6), submit: true }))).body.id;
  await call('owner', 'POST', '/api/content/approve', { items: [{ id, version: 1 }] });
  assert.equal((await call('owner', 'POST', `/api/content/${id}/reschedule`, { when: future(7, '18:00') })).status, 200);
  const g = (await call('owner', 'GET', `/api/content/${id}`)).body; assert.equal(g.status, 'approved'); assert.equal(new Date(g.scheduled_at).toISOString().slice(11, 16), '12:30');
  const past = await call('owner', 'POST', `/api/content/${id}/reschedule`, { when: '2020-01-01T10:00' }); assert.equal(past.status, 400); assert.match(past.body.message, /at least 3 minutes/);
  assert.equal((await call('owner', 'POST', `/api/businesses/${biz}/content`, post({ hook: '', caption: '' }))).status, 400);
  assert.equal((await call('owner', 'POST', `/api/businesses/${biz}/content`, post({ caption: 'x'.repeat(2201) }))).status, 400);
  assert.equal((await call('owner', 'POST', `/api/businesses/${biz}/content`, post({ when: '2020-01-01T10:00' }))).status, 400);
});
test('the calendar returns posts for the days asked, in business time', async () => {
  const day = future(10, '23:30'), start = day.slice(0, 10);
  const id = (await call('owner', 'POST', `/api/businesses/${biz}/content`, post({ when: day, submit: true }))).body.id;
  assert.ok((await call('owner', 'GET', `/api/businesses/${biz}/calendar?start=${start}&days=1`)).body.some((x: any) => x.id === id), 'late evening stays on its own day');
  const before = new Date(start + 'T12:00:00Z'); before.setUTCDate(before.getUTCDate() - 1);
  assert.ok(!(await call('owner', 'GET', `/api/businesses/${biz}/calendar?start=${before.toISOString().slice(0, 10)}&days=1`)).body.some((x: any) => x.id === id));
  assert.equal((await call('owner', 'GET', `/api/businesses/${biz}/calendar?start=nope&days=7`)).status, 400);
});
test('another agency can neither see nor change these posts, nor write into this business', async () => {
  const id = (await call('owner', 'POST', `/api/businesses/${biz}/content`, post({ when: future(8), submit: true }))).body.id;
  assert.equal((await call('rival', 'GET', `/api/content/${id}`)).status, 404);
  assert.equal((await call('rival', 'GET', `/api/businesses/${biz}/content`)).status, 404); assert.equal((await call('rival', 'GET', `/api/businesses/${biz}/calendar?start=2027-01-01&days=7`)).status, 404);
  assert.equal((await call('rival', 'POST', `/api/businesses/${biz}/content`, post())).status, 404);
  assert.deepEqual((await call('rival', 'POST', '/api/content/approve', { items: [{ id, version: 1 }] })).body, { approved: [], skipped: 1 });
  assert.equal((await call('rival', 'PUT', `/api/content/${id}`, { hook: 'x', caption: 'y', cta: '', hashtags: '', expected: 1 })).status, 404);
  assert.equal((await call('rival', 'POST', `/api/content/${id}/reject`, {})).status, 404); assert.equal((await call('rival', 'DELETE', `/api/content/${id}`)).status, 409);
  assert.equal((await call('rival', 'POST', `/api/content/${id}/reschedule`, { when: future(9) })).status, 404);
  assert.equal((await call('owner', 'GET', `/api/content/${id}`)).body.status, 'pending_approval', 'nothing changed');
  assert.equal((await call('rival', 'POST', `/api/businesses/${rivalBiz}/content`, post())).status, 200);
});
