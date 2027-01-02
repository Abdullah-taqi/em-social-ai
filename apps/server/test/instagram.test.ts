// MOCK: Meta is replaced by a stand-in. These tests prove our connection logic only, not live Instagram.
// The database is real PostgreSQL inside Node (PGlite); sign-in is the local stand-in.
import test, { after, before } from 'node:test'; import assert from 'node:assert/strict'; import type { FastifyInstance } from 'fastify';
import { buildApp } from '../src/app.ts'; import type { Config } from '../src/config.ts'; import { openDb, type Db } from '../src/db.ts'; import { openToken, keyRingFromEnv } from '../src/tokens.ts';
const TOKEN = 'mock-access-token-value', KEY = 'k'.repeat(40), SECRET = 'mock-app-secret-value';
const env = { META_APP_ID: '1', META_APP_SECRET: SECRET, META_LOGIN_CONFIG_ID: '2', META_REDIRECT_URI: 'https://example.test/callback', META_GRAPH_VERSION: 'v1.0', TOKEN_ENCRYPTION_KEY: KEY };
let granted = ['instagram_basic', 'instagram_content_publish', 'instagram_manage_insights'], accounts = [{ id: '17', username: 'shop.one' }];
const mockFetch = (async (url: URL) => { const p = url.pathname;
  const body = p.endsWith('/oauth/access_token') ? { access_token: TOKEN, expires_in: 5184000 } : p.endsWith('/me/permissions') ? { data: granted.map(permission => ({ permission, status: 'granted' })) }
    : p.endsWith('/me/assigned_instagram_accounts') ? { data: accounts } : p.endsWith('/me') ? { client_business_id: '999' } : { error: { message: 'unexpected ' + p } };
  return { ok: !('error' in body), status: 'error' in body ? 400 : 200, json: async () => body } as Response; }) as unknown as typeof fetch;
let app: FastifyInstance, db: Db; const T: Record<string, string> = {}; let a = '', b = '', rival = '';
const cfg: Config = { mode: 'local', production: false, port: 0, dataDir: '', databaseUrl: process.env.TEST_DATABASE_URL, appUrl: 'http://app', localSecret: 'test' };
const call = async (who: string, method: string, url: string, payload?: object) => { const r = await app.inject({ method: method as any, url, payload, headers: { authorization: 'Bearer ' + T[who] } }); return { status: r.statusCode, body: r.json() }; };
const biz = (name: string) => ({ name, products: 'Brass', region: 'Roorkee', country: 'India', goal: 'wholesale' });
const stateOf = (url: string) => new URL(url).searchParams.get('state')!;
const connect = async (who: string, org: string) => stateOf((await call(who, 'POST', `/api/businesses/${org}/instagram/connect`)).body.url);
const back = (state: string, code = 'c') => app.inject(`/callback?code=${code}&state=${state}`);
before(async () => { db = await openDb(cfg); app = await buildApp(cfg, db, { rateLimit: 10000, env, fetchImpl: mockFetch });
  for (const n of ['owner', 'rival']) { T[n] = (await app.inject({ method: 'POST', url: '/api/local/signup', payload: { email: n + '@example.test', password: 'password-1', name: n } })).json().token; await call(n, 'GET', '/api/me'); }
  a = (await call('owner', 'POST', '/api/businesses', biz('A'))).body.id; b = (await call('owner', 'POST', '/api/businesses', biz('B'))).body.id; rival = (await call('rival', 'POST', '/api/businesses', biz('Rival'))).body.id; await db.asOwner(q => q(`update workspace_subscriptions set limits = limits || '{"instagram_accounts":100}'`)); /* MOCK setup: room for many accounts */ });
after(async () => { await app.close(); await db.close(); });

test('connect: the secret link works once, the token is stored encrypted and never shown, the account appears', async () => {
  const st = await connect('owner', a); const r = await back(st);
  assert.equal(r.statusCode, 302); assert.equal(r.headers.location, `http://app/b/${a}/settings?instagram=connected`);
  const list = (await call('owner', 'GET', `/api/businesses/${a}/instagram`)).body; assert.equal(list.available, true); assert.deepEqual(list.accounts.map((x: any) => [x.username, x.status]), [['shop.one', 'connected']]);
  assert.ok(!JSON.stringify(list).includes(TOKEN), 'token never leaves the server');
  const [cred] = await db.asService(q => q<any>('select c.connection_id, c.ciphertext, c.nonce, c.key_version from private.connection_credentials c')); assert.ok(!cred.ciphertext.toString('latin1').includes(TOKEN));
  const ring = keyRingFromEnv(env)!; assert.equal(openToken(cred, cred.connection_id, ring), TOKEN);
  assert.throws(() => openToken(cred, '00000000-0000-0000-0000-000000000000', ring));   // bound to its own connection
  const [conn] = await db.asService(q => q<any>('select status, permissions, external_business_id, token_expires_at from social_connections')); assert.equal(conn.status, 'active'); assert.equal(conn.external_business_id, '999'); assert.ok(conn.token_expires_at);
  assert.equal((await back(st)).statusCode, 400, 'a used link is refused');
});
test('connect: missing permission or cancelled or expired stores nothing', async () => {
  const before = (await db.asService(q => q<any>('select count(*)::int n from social_connections')))[0].n;
  granted = ['instagram_basic']; assert.match((await back(await connect('owner', b))).headers.location as string, /instagram=permissions$/);
  granted = ['instagram_basic', 'instagram_content_publish', 'instagram_manage_insights'];
  assert.match((await app.inject(`/callback?state=${await connect('owner', b)}&error=access_denied`)).headers.location as string, /instagram=cancelled$/);
  const fromSetup = stateOf((await call('owner', 'POST', `/api/businesses/${b}/instagram/connect`, { from: 'setup' })).body.url);   // MOCK Meta: returns to the guided Setup
  assert.match((await app.inject(`/callback?state=${fromSetup}&error=access_denied`)).headers.location as string, /\/setup\?step=4&instagram=cancelled$/);
  assert.equal((await call('owner', 'POST', `/api/businesses/${b}/instagram/connect`, { from: 'evil' })).status, 400);
  const st = await connect('owner', b); await db.asService(q => q(`update private.connect_attempts set expires_at = now() - interval '1 minute'`)); assert.match((await back(st)).headers.location as string, /instagram=expired$/);
  accounts = []; assert.match((await back(await connect('owner', b))).headers.location as string, /instagram=none$/); accounts = [{ id: '17', username: 'shop.one' }];
  assert.equal((await db.asService(q => q<any>('select count(*)::int n from social_connections')))[0].n, before);
});
test('an Instagram account already used by another business is never moved', async () => {
  assert.match((await back(await connect('rival', rival))).headers.location as string, /instagram=taken$/);
  assert.deepEqual((await call('rival', 'GET', `/api/businesses/${rival}/instagram`)).body.accounts, []);
  assert.equal((await call('owner', 'GET', `/api/businesses/${a}/instagram`)).body.accounts.length, 1, 'the first business is untouched');
  assert.match((await back(await connect('owner', b))).headers.location as string, /instagram=taken$/, 'also refused inside the same agency');
});
test('when Meta returns several accounts, the ones owned by another business are skipped and the free one is connected', async () => {
  const c = (await call('owner', 'POST', '/api/businesses', biz('C'))).body.id; await db.asOwner(q => q(`update workspace_subscriptions set limits = limits || '{"instagram_accounts":100}'`)); /* MOCK setup: room for many accounts */
  accounts = [{ id: '17', username: 'shop.one' }, { id: '18', username: 'shop.two' }];   // 17 already belongs to the first business
  assert.match((await back(await connect('owner', c))).headers.location as string, /instagram=connected$/);
  assert.deepEqual((await call('owner', 'GET', `/api/businesses/${c}/instagram`)).body.accounts.map((x: any) => x.username), ['shop.two']);
  assert.deepEqual((await call('owner', 'GET', `/api/businesses/${a}/instagram`)).body.accounts.map((x: any) => x.username), ['shop.one'], 'the first business keeps its account');
  const cAcc = (await call('owner', 'GET', `/api/businesses/${c}/instagram`)).body.accounts[0].id; assert.equal((await call('owner', 'POST', `/api/instagram/accounts/${cAcc}/disconnect`)).status, 200);   // leave nothing behind for the next test
  accounts = [{ id: '17', username: 'shop.one' }];
});
test('reconnect keeps the same account and replaces the old authorisation', async () => {
  const [{ id: before }] = await db.asService(q => q<any>(`select id from social_accounts where organization_id = $1`, [a]));
  assert.match((await back(await connect('owner', a))).headers.location as string, /instagram=connected$/);
  const rows = await db.asService(q => q<any>(`select id, status from social_accounts where organization_id = $1`, [a])); assert.deepEqual(rows, [{ id: before, status: 'connected' }]);
  assert.equal((await db.asService(q => q<any>('select count(*)::int n from social_connections where organization_id = $1', [a])))[0].n, 1, 'old authorisation removed');
});
test('only people with access can start a connection or disconnect; disconnecting holds scheduled posts', async () => {
  assert.equal((await call('rival', 'POST', `/api/businesses/${a}/instagram/connect`)).status, 404); assert.equal((await call('rival', 'GET', `/api/businesses/${a}/instagram`)).status, 404);
  const accId = (await call('owner', 'GET', `/api/businesses/${a}/instagram`)).body.accounts[0].id;
  const post = (await call('owner', 'POST', `/api/businesses/${a}/content`, { format: 'image', hook: 'x', caption: 'y', when: new Date(Date.now() + 86400000 + 5.5 * 3600000).toISOString().slice(0, 16), submit: true })).body.id;
  await db.asService(q => q(`update content_items set social_account_id = $2 where id = $1`, [post, accId])); await call('owner', 'POST', '/api/content/approve', { items: [{ id: post, version: 1 }] });
  assert.equal((await call('owner', 'GET', `/api/content/${post}`)).body.status, 'scheduled');
  assert.equal((await call('rival', 'POST', `/api/instagram/accounts/${accId}/disconnect`)).status, 404);
  assert.equal((await call('owner', 'POST', `/api/instagram/accounts/${accId}/disconnect`)).status, 200);
  const g = (await call('owner', 'GET', `/api/content/${post}`)).body; assert.equal(g.status, 'needs_review'); assert.equal(g.attention_reason, 'account_disconnected'); assert.equal(g.approved_version, null);
  assert.deepEqual((await call('owner', 'GET', `/api/businesses/${a}/instagram`)).body.accounts, []);
  assert.equal((await db.asService(q => q<any>('select count(*)::int n from private.connection_credentials')))[0].n, 0, 'the saved access is deleted');
  assert.match((await back(await connect('rival', rival))).headers.location as string, /instagram=connected$/, 'the account is free to connect elsewhere after a disconnect');
});
test('connecting is off, with a plain message, when the encryption key is missing', async () => {
  const off = await buildApp(cfg, db, { rateLimit: 10000, env: { ...env, TOKEN_ENCRYPTION_KEY: 'short' }, fetchImpl: mockFetch });
  const r = await off.inject({ method: 'POST', url: `/api/businesses/${a}/instagram/connect`, headers: { authorization: 'Bearer ' + T.owner } }); assert.equal(r.statusCode, 503); assert.match(r.json().message, /not switched on/);
  assert.equal((await off.inject({ url: `/api/businesses/${a}/instagram`, headers: { authorization: 'Bearer ' + T.owner } })).json().available, false); await off.close();
});
