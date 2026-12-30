// MOCK: the two-step code is a stand-in token (the real one is Supabase's). This proves OUR rules around it, not Supabase's two-step sign-in itself.
import test, { after, before } from 'node:test'; import assert from 'node:assert/strict'; import type { FastifyInstance } from 'fastify';
import { buildApp } from '../src/app.ts'; import type { Config } from '../src/config.ts'; import { openDb, type Db } from '../src/db.ts';
const cfg: Config = { mode: 'local', production: false, port: 0, dataDir: '', databaseUrl: process.env.TEST_DATABASE_URL, appUrl: 'https://app.example.test', localSecret: 'test', requireTwoStep: true };
let app: FastifyInstance, db: Db; const T: Record<string, string> = {}, ID: Record<string, string> = {};
const call = (who: string | null, method: string, url: string, payload?: any) => app.inject({ method: method as any, url, payload, headers: who ? { authorization: 'Bearer ' + T[who] } : {} }).then(r => ({ status: r.statusCode, body: r.json() as any }));
const signup = async (n: string) => { T[n] = (await call(null, 'POST', '/api/local/signup', { email: n + '@example.test', password: 'password-1', name: n })).body.token; await call(n, 'GET', '/api/me'); ID[n] = (await db.asOwner(q => q<{ id: string }>('select id from auth.users where email = $1', [n + '@example.test'])))[0].id; };
const twoStep = async (n: string, ageSeconds = 0) => { T[n] = (await call(n, 'POST', '/api/local/two-step', { ageSeconds })).body.token; };
const boot = async (email: string, recover = false) => (await db.asOwner(q => q<{ out: string }>('select private.bootstrap_admin($1, $2) out', [email, recover])))[0].out;
const why = { reason: 'Because it is needed', confirm: 'CONFIRM' }, tokenOf = (link: string) => link.split('#')[1];
before(async () => { db = await openDb(cfg); app = await buildApp(cfg, db, { rateLimit: 10000, logger: !!process.env.LOG }); for (const n of ['late', 'boss', 'helper', 'limited', 'stranger', 'customer']) await signup(n); });
after(async () => { await app.close(); await db.close(); });

test('ADM-11: set-up makes a single-use link, never stores or logs the token, and the link only works for that email, once', async () => {
  const out = await boot('late@example.test'); assert.equal(out, 'granted', 'the account exists, so the role is granted directly');
  assert.equal(await boot('late@example.test'), 'already', 'running it again changes nothing');
  await db.asOwner(async q => { await q(`select set_config('app.admin_recovery','on',true)`); await q(`delete from platform_admins`); });   // back to "no administrator yet"
  const link = await boot('newbie@example.test'); assert.match(link, /^invite:[0-9a-f]{64}$/); const tok = link.slice(7);
  const stored = JSON.stringify(await db.asOwner(q => q('select * from admin_invitations')) ) + JSON.stringify(await db.asOwner(q => q('select * from audit_logs')));
  assert.ok(!stored.includes(tok), 'only a hash is stored, and the log has no token');
  await signup('newbie'); await twoStep('newbie');
  assert.equal((await call('stranger', 'POST', '/api/admin/accept-invite', { token: tok })).status, 403, 'another account cannot use it');
  assert.equal((await call('newbie', 'GET', '/api/admin')).status, 404, 'not an administrator before accepting');
  assert.equal((await call('newbie', 'POST', '/api/admin/accept-invite', { token: tok })).status, 200);
  assert.equal((await call('newbie', 'POST', '/api/admin/accept-invite', { token: tok })).status, 410, 'single use');
  assert.equal((await call('newbie', 'GET', '/api/admin')).status, 200);
  assert.equal((await call('stranger', 'POST', '/api/admin/accept-invite', { token: 'x'.repeat(40) })).status, 410, 'a made-up code fails');
  await assert.rejects(boot('other@example.test'), /an administrator already exists/, 'once an administrator exists, set-up refuses without --recover');
  assert.equal((await db.asOwner(q => q(`select 1 from audit_logs where action = 'admin.accepted'`))).length, 1);
});
test('ADM-11: set-up cannot be reached through the web app, and an expired link fails', async () => {
  for (const [m, u] of [['POST', '/api/admin/bootstrap'], ['POST', '/api/bootstrap-admin'], ['GET', '/api/admin/setup']]) assert.ok([404, 405].includes((await call('stranger', m, u, {})).status));
  await db.asOwner(async q => { await q(`select set_config('app.admin_recovery','on',true)`); });
  const tok = (await boot('expired@example.test', true)).slice(7); await signup('expired');
  await db.asOwner(q => q(`update admin_invitations set expires_at = now() - interval '1 minute' where lower(email) = 'expired@example.test'`));
  assert.equal((await call('expired', 'POST', '/api/admin/accept-invite', { token: tok })).status, 410);
});
test('ADM-1: an administrator without a recent two-step code gets nothing, a customer cannot even see the area', async () => {
  await boot('boss@example.test', true); assert.equal((await call('boss', 'GET', '/api/admin')).status, 403, 'password only is not enough');
  const me = (await call('boss', 'GET', '/api/me')).body; assert.equal(me.isAdmin, true); assert.equal(me.adminReady, false);
  await twoStep('boss'); assert.equal((await call('boss', 'GET', '/api/me')).body.adminReady, true); assert.equal((await call('boss', 'GET', '/api/admin')).status, 200);
  for (const [m, u] of [['GET', '/api/admin'], ['GET', '/api/admin/admins'], ['GET', '/api/admin/audit'], ['POST', '/api/admin/admins/invite'], ['POST', '/api/admin/settings']]) assert.equal((await call('customer', m, u, {})).status, 404, u);
  assert.equal((await call('customer', 'GET', '/api/me')).body.isAdmin, false);
});
test('ADM-12: invite with a reason and confirmation, a recent two-step code, limited permissions, and revoke', async () => {
  const inv = (b: object) => call('boss', 'POST', '/api/admin/admins/invite', b);
  assert.equal((await inv({ email: 'limited@example.test', permissions: ['manage_customers'] })).status, 400, 'reason and confirmation are required');
  assert.equal((await inv({ email: 'limited@example.test', permissions: ['everything'], ...why })).status, 400, 'unknown permission');
  await twoStep('boss', 3600); const stale = await inv({ email: 'limited@example.test', permissions: ['manage_customers'], ...why }); assert.equal(stale.status, 403); assert.equal(stale.body.code, 'two_step_stale');
  await twoStep('boss'); const a = await inv({ email: 'limited@example.test', permissions: ['manage_customers'], ...why }); assert.equal(a.status, 200); assert.match(a.body.link, /^https:\/\/app\.example\.test\/admin-invite#/);
  const b = await inv({ email: 'limited@example.test', permissions: ['manage_customers'], ...why }); assert.equal((await call('limited', 'POST', '/api/admin/accept-invite', { token: tokenOf(a.body.link) })).status, 410, 'a newer invitation replaces the older one');
  const list = (await call('boss', 'GET', '/api/admin/admins')).body; assert.equal(list.invitations.length, 1); assert.ok(!JSON.stringify(list).includes(tokenOf(b.body.link)));
  await twoStep('limited'); assert.equal((await call('limited', 'POST', '/api/admin/accept-invite', { token: tokenOf(b.body.link) })).status, 200);
  const who = (await call('limited', 'GET', '/api/admin')).body.permissions; assert.deepEqual(who, ['manage_customers']);
  assert.equal((await call('limited', 'POST', '/api/admin/settings', { maintenance_mode: true, publishing_paused: false, paid_ai_paused: false })).status, 403, 'no platform permission');
  assert.equal((await call('limited', 'POST', '/api/admin/admins/invite', { email: 'x@example.test', permissions: ['manage_customers'], ...why })).status, 403, 'cannot invite administrators');
  const cid = ID.customer; assert.equal((await call('limited', 'POST', `/api/admin/users/${cid}/status`, { status: 'active', reason: 'check it works' })).status, 200, 'can manage customers');
  assert.equal((await call('boss', 'POST', `/api/admin/users/${ID.limited}/status`, { status: 'suspended', reason: 'no way' })).status, 400, 'administrators are changed only on the Administrators page');
  const third = await inv({ email: 'helper@example.test', permissions: ['manage_admins'], ...why }); const row = list.invitations[0];
  assert.equal((await call('boss', 'POST', `/api/admin/invitations/${(await call('boss', 'GET', '/api/admin/admins')).body.invitations[0].id}/revoke`, why)).status, 200);
  await twoStep('helper'); assert.equal((await call('helper', 'POST', '/api/admin/accept-invite', { token: tokenOf(third.body.link) })).status, 410, 'a revoked invitation fails'); assert.ok(row.id);
});
test('ADM-12 and ADM-14: suspend, restore and remove access take effect on the very next request; nobody changes themselves', async () => {
  const t = async (b: object) => { await twoStep('boss'); return call('boss', 'POST', `/api/admin/admins/${ID.limited}/status`, { ...why, ...b }); };
  assert.equal((await call('limited', 'GET', '/api/admin')).status, 200);
  assert.equal((await t({ status: 'suspended' })).status, 200); assert.equal((await call('limited', 'GET', '/api/admin')).status, 404, 'the same token stops working at once');
  assert.equal((await call('limited', 'GET', '/api/me')).body.isAdmin, false);
  assert.equal((await t({ status: 'active' })).status, 200); assert.equal((await call('limited', 'GET', '/api/admin')).status, 200);
  assert.equal((await call('boss', 'POST', `/api/admin/admins/${ID.boss}/status`, { ...why, status: 'suspended' })).status, 400, 'not yourself');
  assert.equal((await call('boss', 'POST', `/api/admin/admins/${ID.boss}/permissions`, { ...why, permissions: ['manage_customers'] })).status, 400, 'not your own permissions');
  assert.equal((await call('boss', 'POST', `/api/admin/admins/${ID.limited}/permissions`, { ...why, permissions: ['manage_customers', 'manage_platform'] })).status, 200);
  assert.deepEqual((await call('limited', 'GET', '/api/admin')).body.permissions, ['manage_customers', 'manage_platform']);
  assert.equal((await t({ status: 'revoked' })).status, 200); assert.equal((await call('limited', 'GET', '/api/admin')).status, 404);
  assert.equal((await t({ status: 'active' })).status, 409, 'removed access needs a new invitation');
  assert.equal((await call('customer', 'POST', `/api/admin/admins/${ID.limited}/status`, { ...why, status: 'active' })).status, 404);
});
test('ADM-13: the last administrator who can manage administrators cannot be suspended, removed or reduced, by anyone', async () => {
  const only = async (sql: string, args: any[] = []) => db.asService(q => q(sql, args));
  await twoStep('boss'); assert.equal((await call('boss', 'POST', `/api/admin/admins/${ID.newbie}/status`, { ...why, status: 'revoked' })).status, 200, 'the first set-up administrator is removed, so boss is alone');
  await assert.rejects(only(`update platform_admins set status = 'suspended' where user_id = $1`, [ID.boss]), /last admin/);
  await assert.rejects(only(`update platform_admins set status = 'revoked' where user_id = $1`, [ID.boss]), /last admin/);
  await assert.rejects(only(`update platform_admins set permissions = array['manage_customers'] where user_id = $1`, [ID.boss]), /last admin/);
  await assert.rejects(only(`delete from platform_admins where user_id = $1`, [ID.boss]), /last admin/);
  // two administrators who can manage administrators: either may go, never both
  await twoStep('boss'); const inv = await call('boss', 'POST', '/api/admin/admins/invite', { email: 'helper@example.test', permissions: ['manage_admins'], ...why });
  await twoStep('helper'); await call('helper', 'POST', '/api/admin/accept-invite', { token: tokenOf(inv.body.link) }); await twoStep('helper');
  assert.equal((await call('helper', 'POST', `/api/admin/admins/${ID.boss}/status`, { ...why, status: 'suspended' })).status, 200, 'with a second administrator the first can be suspended');
  await assert.rejects(only(`update platform_admins set status = 'suspended' where user_id = $1`, [ID.helper]), /last admin/, 'and now the second is the last one');
  assert.equal((await call('boss', 'GET', '/api/admin')).status, 404);
  // the way back is the set-up script run on purpose with --recover, and it is logged
  assert.equal(await boot('boss@example.test', true), 'granted'); assert.equal((await db.asOwner(q => q(`select 1 from audit_logs where action = 'admin.recovered'`))).length >= 2, true);
  await twoStep('boss'); assert.equal((await call('boss', 'GET', '/api/admin')).status, 200);
  // a real lock-out (nobody active left, done here with the recovery switch the script uses): plain set-up works again
  await db.asOwner(async q => { await q(`select set_config('app.admin_recovery','on',true)`); await q(`update platform_admins set status = 'suspended'`); });
  assert.equal((await call('boss', 'GET', '/api/admin')).status, 404); assert.equal(await boot('boss@example.test'), 'granted');
  await twoStep('boss'); assert.equal((await call('boss', 'GET', '/api/admin')).status, 200);
});
test('ADM-14: the audit log cannot be edited or deleted, hides tokens, and can be searched', async () => {
  for (const sql of [`update audit_logs set action = 'x'`, `delete from audit_logs`, `truncate audit_logs`]) { await assert.rejects(db.asService(q => q(sql)), /cannot be changed|permission denied/); await assert.rejects(db.asOwner(q => q(sql)), /cannot be changed/); }
  await twoStep('boss'); const all = (await call('boss', 'GET', '/api/admin/audit')).body.lines; const actions = new Set(all.map((l: any) => l.action));
  for (const a of ['admin.invited', 'admin.accepted', 'admin.suspended', 'admin.restored', 'admin.revoked', 'admin.permissions_changed', 'admin.invite_revoked', 'admin.recovered']) assert.ok(actions.has(a), a);
  const text = JSON.stringify(all); assert.ok(!/admin-invite|token/i.test(text), 'no links or tokens in the log'); assert.ok(all.every((l: any) => l.id));
  const found = (await call('boss', 'GET', '/api/admin/audit?q=limited%40example')).body.lines; assert.ok(found.length > 0 && found.length < all.length);
  const older = (await call('boss', 'GET', `/api/admin/audit?before=${all[all.length - 1].id}`)).body.lines; assert.ok(older.every((l: any) => l.id < all[all.length - 1].id));
  assert.equal((await call('stranger', 'GET', '/api/admin/audit')).status, 404);
});
