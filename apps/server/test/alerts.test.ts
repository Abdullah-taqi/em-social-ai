// UX-8, IG-7: alerts when a post stops or Instagram access is lost. Local test sign-in is a MOCK; no Instagram is contacted.
import test, { after, before } from 'node:test'; import assert from 'node:assert/strict'; import { randomUUID } from 'node:crypto'; import type { FastifyInstance } from 'fastify';
import { buildApp } from '../src/app.ts'; import type { Config } from '../src/config.ts'; import { openDb, type Db } from '../src/db.ts';
const cfg: Config = { mode: 'local', production: false, port: 0, dataDir: '', databaseUrl: process.env.TEST_DATABASE_URL, appUrl: 'https://app.example.test', localSecret: 'test' };
let app: FastifyInstance, db: Db; const T: Record<string, string> = {};
const call = (who: string, method: string, url: string, payload?: any) => app.inject({ method: method as any, url, payload, headers: { authorization: 'Bearer ' + T[who] } }).then(r => ({ status: r.statusCode, body: r.json() as any }));
before(async () => { db = await openDb(cfg); app = await buildApp(cfg, db, { rateLimit: 10000 });
  for (const n of ['cara', 'dan']) { T[n] = (await app.inject({ method: 'POST', url: '/api/local/signup', payload: { email: n + '@example.test', password: 'password-1', name: n } })).json().token; await call(n, 'GET', '/api/me'); } });
after(async () => { await app.close(); await db.close(); });

test('UX-8, IG-7: the owner is told once when a post stops or Instagram access is lost, nobody else is, and alerts can be marked read', async () => {
  const org = (await call('cara', 'POST', '/api/businesses', { name: 'Cara shop', products: 'x', region: 'r', country: 'c', goal: 'sales' })).body.id as string;
  await call('dan', 'POST', '/api/businesses', { name: 'Dan shop', products: 'x', region: 'r', country: 'c', goal: 'sales' });
  const conn = randomUUID(), acc = randomUUID(), item = randomUUID();
  await db.asService(async q => {
    await q('insert into social_connections(id, organization_id) values ($1,$2)', [conn, org]);
    await q('insert into social_accounts(id, organization_id, connection_id, external_id, username) values ($1,$2,$3,$4,$5)', [acc, org, conn, 'ig-alert', 'carashop']);
    await q(`insert into content_items(id, organization_id, social_account_id, format, status, current_version, approved_version, scheduled_at) values ($1,$2,$3,'story','scheduled',1,1, now())`, [item, org, acc]);
    await q(`update content_items set status = 'needs_review', attention_reason = 'missed_time' where id = $1`, [item]);
    await q(`update content_items set attention_reason = 'missed_time' where id = $1`, [item]);   // same status again: no second alert
    await q(`update social_accounts set status = 'needs_reconnect' where id = $1`, [acc]); });
  const mine = (await call('cara', 'GET', '/api/notifications')).body; assert.equal(mine.unread, 2); assert.equal(mine.items.length, 2);
  const post = mine.items.find((n: any) => n.kind === 'post_problem'), acct = mine.items.find((n: any) => n.kind === 'account_reconnect');
  assert.equal(post.body.reason, 'missed_time'); assert.equal(post.body.item, item); assert.equal(acct.body.account, 'carashop');
  assert.equal((await call('cara', 'GET', '/api/notifications/count')).body.unread, 2);
  const his = (await call('dan', 'GET', '/api/notifications')).body; assert.equal(his.items.length, 0, 'another business owner sees nothing'); assert.equal(his.unread, 0);
  assert.equal((await call('dan', 'POST', '/api/notifications/read', {})).status, 200); assert.equal((await call('cara', 'GET', '/api/notifications/count')).body.unread, 2, 'their read does not touch mine');
  await call('cara', 'POST', '/api/notifications/read', { id: post.id }); assert.equal((await call('cara', 'GET', '/api/notifications/count')).body.unread, 1);
  await call('cara', 'POST', '/api/notifications/read', {}); assert.equal((await call('cara', 'GET', '/api/notifications/count')).body.unread, 0);
});
