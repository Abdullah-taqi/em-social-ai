// BRD-1 to BRD-4. Uses the local test sign-in (a MOCK of real sign-in); no AI or Instagram is involved.
import test, { after, before } from 'node:test'; import assert from 'node:assert/strict'; import type { FastifyInstance } from 'fastify';
import { buildApp } from '../src/app.ts'; import type { Config } from '../src/config.ts'; import { openDb, type Db } from '../src/db.ts';
const cfg: Config = { mode: 'local', production: false, port: 0, dataDir: '', databaseUrl: process.env.TEST_DATABASE_URL, appUrl: 'https://app.example.test', localSecret: 'test' };
let app: FastifyInstance, db: Db; const T: Record<string, string> = {};
const call = (who: string, method: string, url: string, payload?: any) => app.inject({ method: method as any, url, payload, headers: { authorization: 'Bearer ' + T[who] } }).then(r => ({ status: r.statusCode, body: r.json() as any }));
before(async () => { db = await openDb(cfg); app = await buildApp(cfg, db, { rateLimit: 10000 });
  for (const n of ['amy', 'bob']) { T[n] = (await app.inject({ method: 'POST', url: '/api/local/signup', payload: { email: n + '@example.test', password: 'password-1', name: n } })).json().token; await call(n, 'GET', '/api/me'); } });
after(async () => { await app.close(); await db.close(); });

test('BRD-1 to BRD-4: the brand profile is saved with a short summary, instructions keep every version, and another business cannot read or change them', async () => {
  const mk = async (n: string) => (await call(n, 'POST', '/api/businesses', { name: n + ' shop', products: 'x', region: 'r', country: 'c', goal: 'sales' })).body.id as string;
  const amy = await mk('amy'), bob = await mk('bob');
  const put = await call('amy', 'PUT', `/api/businesses/${amy}/brand`, { tone: 'warm', visual_style: 'bright', caption_style: 'short', languages: ['English', 'Hindi'], words_to_use: ['handmade'], words_to_avoid: ['cheap'], restricted_topics: ['politics'] });
  assert.equal(put.status, 200); assert.match(put.body.summary, /Tone: warm\./); assert.match(put.body.summary, /Never use these words: cheap\./);
  const got = (await call('amy', 'GET', `/api/businesses/${amy}/brand`)).body; assert.deepEqual(got.profile.words_to_avoid, ['cheap']); assert.equal(got.profile.ai_summary, put.body.summary);
  assert.equal((await call('amy', 'POST', `/api/businesses/${amy}/instructions`, { body: 'Post on Fridays' })).body.version, 1);
  assert.equal((await call('amy', 'POST', `/api/businesses/${amy}/instructions`, { body: 'Use white backgrounds' })).body.version, 2);
  assert.equal((await call('amy', 'POST', `/api/businesses/${amy}/instructions`, { body: '   ' })).status, 400, 'empty text is refused');
  assert.equal((await call('amy', 'POST', `/api/businesses/${amy}/instructions/1/restore`)).body.version, 3, 'restoring adds a copy, history is kept');
  const after3 = (await call('amy', 'GET', `/api/businesses/${amy}/brand`)).body; assert.equal(after3.instructions, 'Post on Fridays'); assert.equal(after3.versions.length, 3);
  assert.equal((await call('amy', 'POST', `/api/businesses/${amy}/instructions/9/restore`)).status, 404);
  // Isolation between businesses
  assert.equal((await call('bob', 'GET', `/api/businesses/${amy}/brand`)).status, 404);
  assert.notEqual((await call('bob', 'PUT', `/api/businesses/${amy}/brand`, { tone: 'hacked' })).status, 200);
  assert.notEqual((await call('bob', 'POST', `/api/businesses/${amy}/instructions`, { body: 'hacked' })).status, 200);
  assert.equal((await call('amy', 'GET', `/api/businesses/${amy}/brand`)).body.profile.tone, 'warm');
  assert.equal((await call('bob', 'GET', `/api/businesses/${bob}/brand`)).body.instructions, '', 'Bob starts empty');
});
