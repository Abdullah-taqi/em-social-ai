// STR-8, STR-9, WK-15: the weekly plan is set once, is private to the business, and Recommended always uses the stored numbers.
import test, { after, before } from 'node:test'; import assert from 'node:assert/strict'; import type { FastifyInstance } from 'fastify';
import { buildApp } from '../src/app.ts'; import type { Config } from '../src/config.ts'; import { openDb, type Db } from '../src/db.ts';
const cfg: Config = { mode: 'local', production: false, port: 0, dataDir: '', databaseUrl: process.env.TEST_DATABASE_URL, appUrl: 'https://app.example.test', localSecret: 'test' };
let app: FastifyInstance, db: Db, amy: string, bob: string, org: string;
const call = (t: string, method: string, url: string, payload?: any) => app.inject({ method: method as any, url, payload, headers: { authorization: 'Bearer ' + t } });
before(async () => { db = await openDb(cfg); app = await buildApp(cfg, db, { rateLimit: 10000, ai: null });
  const su = async (e: string) => (await app.inject({ method: 'POST', url: '/api/local/signup', payload: { email: e, password: 'password-1', name: 'o' } })).json().token as string;
  amy = await su('pl1@example.test'); bob = await su('pl2@example.test'); for (const t of [amy, bob]) await call(t, 'GET', '/api/me');
  org = (await call(amy, 'POST', '/api/businesses', { name: 'Plan Co', products: 'x', region: 'r', country: 'c', goal: 'sales' })).json().id; });
after(async () => { await app.close(); await db.close(); });
test('STR-8, STR-9: a new business starts on the recommended plan, labelled as guidance, with the AI plan not yet offered', async () => {
  const r = (await call(amy, 'GET', `/api/businesses/${org}/plan`)).json(); assert.equal(r.saved, false); assert.equal(r.plan.strategy, 'recommended'); assert.equal(r.plan.feed, 3); assert.equal(r.plan.reels, 2); assert.equal(r.plan.stories, 5);
  assert.match(r.preset.note, /no required number/); assert.equal(r.ai_ready, false); });
test('STR-8, WK-15: Recommended ignores typed numbers; My own keeps them; the review day is saved', async () => {
  assert.equal((await call(amy, 'PUT', `/api/businesses/${org}/plan`, { strategy: 'recommended', feed: 9, reels: 9, stories: 9, days: [0], review_weekday: 6, review_hour: 9 })).statusCode, 200);
  let r = (await call(amy, 'GET', `/api/businesses/${org}/plan`)).json(); assert.equal(r.saved, true); assert.equal(r.plan.feed, 3); assert.equal(r.plan.review_weekday, 6); assert.equal(r.plan.review_hour, 9);
  assert.equal((await call(amy, 'PUT', `/api/businesses/${org}/plan`, { strategy: 'custom', feed: 2, reels: 1, stories: 0, days: [5, 2], review_weekday: 0, review_hour: 18 })).statusCode, 200);
  r = (await call(amy, 'GET', `/api/businesses/${org}/plan`)).json(); assert.equal(r.plan.strategy, 'custom'); assert.equal(r.plan.feed, 2); assert.deepEqual(r.plan.days, [2, 5]); assert.equal(r.plan.stories, 0); });
test('STR-8: the AI plan cannot be chosen yet, too many posts are refused, and other businesses cannot read or change it', async () => {
  assert.equal((await call(amy, 'PUT', `/api/businesses/${org}/plan`, { strategy: 'ai', review_weekday: 0, review_hour: 18 })).statusCode, 400);
  assert.equal((await call(amy, 'PUT', `/api/businesses/${org}/plan`, { strategy: 'custom', feed: 10, reels: 10, stories: 0, days: [1], review_weekday: 0, review_hour: 18 })).statusCode, 400);
  assert.equal((await call(bob, 'GET', `/api/businesses/${org}/plan`)).statusCode, 404);
  assert.equal((await call(bob, 'PUT', `/api/businesses/${org}/plan`, { strategy: 'custom', feed: 1, reels: 1, stories: 0, days: [1], review_weekday: 0, review_hour: 18 })).statusCode, 404); });
