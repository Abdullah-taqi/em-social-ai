// Real PostgreSQL rules running inside Node (PGlite). Sign-in is the local stand-in, not Supabase.
import test, { after, before } from 'node:test'; import assert from 'node:assert/strict'; import type { FastifyInstance } from 'fastify';
import { buildApp } from '../src/app.ts'; import { loadConfig, type Config } from '../src/config.ts'; import { openDb, type Db } from '../src/db.ts';
let app: FastifyInstance, db: Db; const T: Record<string, string> = {}, O: Record<string, string> = {};
const cfg: Config = { mode: 'local', production: false, port: 0, dataDir: '', databaseUrl: process.env.TEST_DATABASE_URL, appUrl: 'http://app', localSecret: 'test' };
const call = async (who: string | null, method: string, url: string, payload?: object) => { const r = await app.inject({ method: method as any, url, payload, headers: who ? { authorization: 'Bearer ' + T[who] } : {} }); return { status: r.statusCode, body: r.json() }; };
const biz = (name: string) => ({ name, products: 'Brass items', region: 'Roorkee', country: 'India', goal: 'wholesale' });
before(async () => { db = await openDb(cfg); app = await buildApp(cfg, db, { rateLimit: 10000 });
  for (const n of ['owner', 'client', 'rival', 'admin']) { T[n] = (await call(null, 'POST', '/api/local/signup', { email: n + '@example.test', password: 'password-1', name: n })).body.token; assert.equal((await call(n, 'GET', '/api/me')).status, 200); } });
after(async () => { await app.close(); await db.close(); });

test('production refuses to start with local sign-in', () => { assert.throws(() => loadConfig({ NODE_ENV: 'production' }), /development only/); });
test('sign-in: wrong password, duplicate email, missing and forged tokens are refused', async () => {
  assert.equal((await call(null, 'POST', '/api/local/signin', { email: 'owner@example.test', password: 'password-2' })).status, 401);
  assert.equal((await call(null, 'POST', '/api/local/signup', { email: 'OWNER@example.test', password: 'password-1' })).status, 409);
  assert.equal((await call(null, 'GET', '/api/me')).status, 401); T.fake = T.owner.slice(0, -3) + 'abc'; assert.equal((await call('fake', 'GET', '/api/me')).status, 401);
});
test('one owner creates several businesses in one workspace', async () => {
  for (const n of ['Tajdaar', 'Lebras']) O[n] = (await call('owner', 'POST', '/api/businesses', biz(n))).body.id;
  O.Rival = (await call('rival', 'POST', '/api/businesses', biz('Rival'))).body.id;
  const me = (await call('owner', 'GET', '/api/me')).body; assert.deepEqual(me.businesses.map((b: any) => b.name), ['Tajdaar', 'Lebras']); assert.equal(new Set(me.businesses.map((b: any) => b.workspace_id)).size, 1);
  const bad = await call('owner', 'POST', '/api/businesses', { ...biz('x'), goal: 'nope' }); assert.equal(bad.status, 400); assert.deepEqual(bad.body.fields, ['goal']);
});
test('another agency cannot view, edit, pause, invite or list', async () => {
  const p = '/api/businesses/' + O.Tajdaar;
  for (const [m, u, b] of [['GET', p], ['PATCH', p, { name: 'x' }], ['POST', p + '/pause', { paused: true }], ['POST', p + '/invitations', { email: 'a@b.co' }], ['GET', p + '/access']] as const) assert.equal((await call('rival', m, u, b)).status, 404, m + u);
});
test('editing keeps to allowed details', async () => {
  assert.equal((await call('owner', 'PATCH', '/api/businesses/' + O.Tajdaar, { description: "It's brass", website: 'https://example.com' })).status, 200);
  assert.equal((await call('owner', 'PATCH', '/api/businesses/' + O.Tajdaar, { website: 'javascript:alert(1)' })).status, 400);
  assert.equal((await call('owner', 'PATCH', '/api/businesses/' + O.Tajdaar, { status: 'suspended' })).status, 400);
  assert.equal((await call('owner', 'GET', '/api/businesses/' + O.Tajdaar)).body.description, "It's brass");
});
test('invited client sees one business, no prices, and the link works once for that email only', async () => {
  const { link } = (await call('owner', 'POST', `/api/businesses/${O.Tajdaar}/invitations`, { email: 'Client@example.test' })).body, token = link.split('#')[1];
  assert.equal((await call('rival', 'POST', '/api/invitations/accept', { token })).status, 403);
  assert.equal((await call('client', 'POST', '/api/invitations/accept', { token })).body.id, O.Tajdaar);
  assert.equal((await call('client', 'POST', '/api/invitations/accept', { token })).status, 410);
  assert.deepEqual((await call('client', 'GET', '/api/me')).body.businesses.map((b: any) => b.name), ['Tajdaar']);
  const b = (await call('client', 'GET', '/api/businesses/' + O.Tajdaar)).body; assert.equal(b.plan, null); assert.equal(b.is_owner, false);
  assert.equal((await call('client', 'GET', '/api/businesses/' + O.Lebras)).status, 404); assert.equal((await call('client', 'POST', `/api/businesses/${O.Tajdaar}/invitations`, { email: 'z@z.co' })).status, 404);
  const who = (await call('owner', 'GET', `/api/businesses/${O.Tajdaar}/access`)).body[0].id; await call('owner', 'POST', `/api/businesses/${O.Tajdaar}/access/${who}/billing`, { allowed: true });
  assert.equal((await call('client', 'GET', '/api/businesses/' + O.Tajdaar)).body.plan.name, 'EM Solo');
});
test('client can pause, but cannot lift an agency pause', async () => {
  const p = `/api/businesses/${O.Tajdaar}/pause`; for (const v of [true, false]) assert.equal((await call('client', 'POST', p, { paused: v })).status, 200);
  await call('owner', 'POST', p, { paused: true }); await call('client', 'POST', p, { paused: true }); assert.equal((await call('client', 'POST', p, { paused: false })).status, 403); assert.equal((await call('owner', 'POST', p, { paused: false })).status, 200);
});
test('admin area is hidden from customers; suspension works, keeps data and is logged', async () => {
  assert.equal((await call('owner', 'GET', '/api/admin')).status, 404);
  await db.asOwner(q => q(`insert into platform_admins select id from auth.users where email='admin@example.test'`));
  const s = (t: string, i: string, status: string) => call('admin', 'POST', `/api/admin/${t}/${i}/status`, { status, reason: 'Unpaid invoice' });
  assert.equal((await s('businesses', O.Rival, 'suspended')).status, 200); assert.equal((await call('rival', 'GET', '/api/businesses/' + O.Rival)).body.status_reason, 'Unpaid invoice');
  const a = (await call('admin', 'GET', '/api/admin')).body; assert.equal(a.log[0].action, 'business.suspended'); assert.ok(!JSON.stringify(a).includes('password'));
  const rival = a.users.find((u: any) => u.email === 'rival@example.test').id; await s('users', rival, 'suspended');
  assert.equal((await call('rival', 'GET', '/api/me')).status, 403); assert.equal((await call('rival', 'GET', '/api/businesses/' + O.Rival)).status, 404); assert.equal((await call('rival', 'POST', '/api/businesses', biz('y'))).status, 403);
  await s('users', rival, 'active'); assert.equal((await call('rival', 'GET', '/api/me')).body.businesses.length, 1);
});
test('removed client loses access at once', async () => {
  const [m] = (await call('owner', 'GET', `/api/businesses/${O.Tajdaar}/access`)).body; await call('owner', 'DELETE', `/api/businesses/${O.Tajdaar}/access/${m.id}`);
  assert.equal((await call('client', 'GET', '/api/me')).body.businesses.length, 0);
});
