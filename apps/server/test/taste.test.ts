// LRN-1..LRN-5, BRD-9, BRD-10: what a business likes and dislikes is learned from approvals and rejections, private to the business, and only the customer makes it permanent.
import test, { after, before } from 'node:test'; import assert from 'node:assert/strict'; import type { FastifyInstance } from 'fastify'; import sharp from 'sharp';
import { buildPrompt } from '../src/ai.ts'; import { layoutName } from '../src/design.ts'; import { buildApp } from '../src/app.ts'; import type { Config } from '../src/config.ts'; import { openDb, type Db } from '../src/db.ts'; import { tasteForPrompt, suggestLook, avoidLayouts, traitLabel, EMPTY_TASTE } from '../src/taste.ts';
const cfg: Config = { mode: 'local', production: false, port: 0, dataDir: '', databaseUrl: process.env.TEST_DATABASE_URL, appUrl: 'https://app.example.test', localSecret: 'test' };
let app: FastifyInstance, db: Db, amy: string, bob: string, org: string, bobOrg: string, photo: string, night: string, light: string;
const call = (t: string, method: string, url: string, payload?: any) => app.inject({ method: method as any, url, payload, headers: { authorization: 'Bearer ' + t } });
const view = async (t = amy, o = org) => (await call(t, 'GET', `/api/businesses/${o}/taste`)).json().items as any[]; const find = (items: any[], trait: string) => items.find(x => x.trait === trait);
/** Makes a post carrying a festival design, sends it for approval, then approves or rejects it. */
async function post(asset: string, how: 'approve' | { reject: string | null }, o = org, t = amy, caption = 'A short line.') {
  const c = (await call(t, 'POST', `/api/businesses/${o}/content`, { format: 'image', hook: 'Hello', caption, cta: '', hashtags: '', when: null, submit: false })).json(); const v = (await call(t, 'PUT', `/api/content/${c.id}/media`, { expected: 1, assets: [asset] })).json().version;
  assert.equal((await call(t, 'POST', `/api/content/${c.id}/submit`)).statusCode, 200);
  const r = how === 'approve' ? await call(t, 'POST', '/api/content/approve', { items: [{ id: c.id, version: v }] }) : await call(t, 'POST', `/api/content/${c.id}/reject`, { reason: how.reject }); assert.equal(r.statusCode, 200, r.body); return c.id as string; }
before(async () => { db = await openDb(cfg); app = await buildApp(cfg, db, { rateLimit: 10000, ai: null });
  const su = async (e: string) => (await app.inject({ method: 'POST', url: '/api/local/signup', payload: { email: e, password: 'password-1', name: 'o' } })).json().token as string;
  amy = await su('tz1@example.test'); bob = await su('tz2@example.test'); for (const t of [amy, bob]) await call(t, 'GET', '/api/me');
  const mk = async (t: string, n: string) => (await call(t, 'POST', '/api/businesses', { name: n, products: 'x', region: 'r', country: 'c', goal: 'sales' })).json().id as string; org = await mk(amy, 'Amy Brass'); bobOrg = await mk(bob, 'Bob Leather');
  const img = await sharp({ create: { width: 1200, height: 1200, channels: 3, background: { r: 200, g: 30, b: 30 } } }).jpeg().toBuffer();
  photo = (await app.inject({ method: 'POST', url: `/api/businesses/${org}/media?name=r.jpg&rights=1`, payload: img, headers: { authorization: 'Bearer ' + amy, 'content-type': 'image/jpeg' } })).json().id;
  const d = async (look: string, festival = 'diwali') => (await call(amy, 'POST', `/api/businesses/${org}/designs`, { festival, look, format: 'feed', media_id: photo })).json().id as string; night = await d('night'); light = await d('light', 'holi'); });
after(async () => { await app.close(); await db.close(); });

test('LRN-1: approvals count as likes, and a design reason counts against the look and layout only', async () => {
  assert.deepEqual(await view(), []);
  await post(light, 'approve'); const a = await view(); assert.equal(find(a, 'look:light').likes, 1); assert.equal(find(a, 'festival:holi').likes, 1); assert.equal(find(a, 'format:image').likes, 1); assert.ok(find(a, 'caption:short'));
  assert.equal(find(a, 'look:light').label, 'The light look on designs'); assert.equal(find(a, 'look:light').state, 'lean_towards');
  await post(night, { reject: 'design_style' }); const b = await view(); assert.equal(find(b, 'look:night').dislikes, 1); assert.equal(find(b, 'look:night').state, 'lean_away'); assert.equal(find(b, 'format:image').dislikes, 0, 'a design reason does not count against the post type');
  await post(night, { reject: 'wrong_time' }); const c = await view(); assert.equal(find(c, 'look:night').dislikes, 1, 'a timing reason counts against nothing');
});
test('LRN-2: the next suggestion leans straight away: designs start on the liked look and skip a disliked layout', async () => {
  const o = (await call(amy, 'GET', `/api/businesses/${org}/designs/options`)).json(); assert.equal(o.suggested_look, 'light'); assert.ok(o.liked_looks.includes('light')); assert.deepEqual(o.avoid_looks, []);
  const orig = layoutName('Amy Brass|', 'diwali'); assert.ok(find(await view(), 'layout:' + orig).dislikes >= 1, 'the layout of the rejected design is disliked: ' + orig);
  assert.notEqual(o.festivals.find((f: any) => f.id === 'diwali').layout, orig, 'a disliked layout is skipped for the next one in the business\'s order');
  const p = buildPrompt({ business: { name: 'A' }, summary: '', instructions: '', preferences: [], format: 'image', idea: 'x', taste: tasteForPrompt({ rows: [{ trait: 'caption:short', likes: 2, dislikes: 0, rule: null }, { trait: 'caption:long', likes: 0, dislikes: 2, rule: 'avoid' }, { trait: 'look:night', likes: 0, dislikes: 3, rule: null }] }) });
  assert.match(p.user, /leaning towards: Short captions/); assert.match(p.user, /never: Long captions/); assert.doesNotMatch(p.user, /night/i, 'design looks are not sent to the writer'); assert.ok(p.user.indexOf('Learned from') < p.user.indexOf('</business_data>'), 'inside the data block, so it cannot change the rules');
  assert.doesNotMatch(buildPrompt({ business: { name: 'A' }, summary: '', instructions: '', preferences: [], format: 'image', idea: 'x' }).user, /Learned from/, 'nothing learned, nothing said');
});
test('LRN-3: one rejection is never a rule; after a repeated pattern the customer may accept one, and it is hard', async () => {
  const one = find(await view(), 'look:night'); assert.equal(one.offer, null); assert.equal((await call(amy, 'POST', `/api/businesses/${org}/taste/rules`, { trait: 'look:night', mode: 'avoid' })).statusCode, 400, 'not enough learned yet');
  await post(night, { reject: 'design_style' }); const two = find(await view(), 'look:night'); assert.equal(two.dislikes, 2); assert.equal(two.offer, 'avoid');
  assert.equal((await call(amy, 'POST', `/api/businesses/${org}/taste/rules`, { trait: 'look:night', mode: 'prefer' })).statusCode, 400, 'the wrong way round is refused');
  assert.equal((await call(amy, 'POST', `/api/businesses/${org}/taste/rules`, { trait: 'look:light', mode: 'avoid' })).statusCode, 400, 'a liked trait cannot be avoided');
  assert.equal((await call(amy, 'POST', `/api/businesses/${org}/taste/rules`, { trait: 'look:night', mode: 'avoid' })).statusCode, 200);
  const ruled = find(await view(), 'look:night'); assert.equal(ruled.rule, 'avoid'); assert.equal(ruled.state, 'avoid'); assert.equal(ruled.offer, null);
  assert.ok((await call(amy, 'GET', `/api/businesses/${org}/designs/options`)).json().avoid_looks.includes('night'));
  for (const bad of ['nonsense', 'look:', 'x:y', 'look:night; drop table', 'a'.repeat(50) + ':b']) assert.equal((await call(amy, 'POST', `/api/businesses/${org}/taste/rules`, { trait: bad, mode: 'avoid' })).statusCode, 400, bad);
  assert.equal((await call(amy, 'POST', `/api/businesses/${org}/taste/rules/remove`, { trait: 'look:night' })).statusCode, 200); assert.equal(find(await view(), 'look:night').rule, null);
});
test('LRN-4: the customer can forget one item or everything, and it is deleted', async () => {
  assert.equal((await call(amy, 'POST', `/api/businesses/${org}/taste/forget`, { trait: 'look:night' })).json().forgotten, 1); assert.equal(find(await view(), 'look:night'), undefined);
  assert.ok((await view()).length > 0); assert.ok((await call(amy, 'POST', `/api/businesses/${org}/taste/forget`, {})).json().forgotten >= 1); assert.deepEqual(await view(), []);
});
test('LRN-5: learning is private to each business', async () => {
  await post(light, 'approve'); assert.ok((await view()).length > 0); assert.deepEqual(await view(bob, bobOrg), [], 'Bob sees nothing of Amy\'s');
  for (const [m, u, b] of [['GET', 'taste'], ['POST', 'taste/forget', {}], ['POST', 'taste/rules', { trait: 'look:light', mode: 'prefer' }], ['POST', 'taste/rules/remove', { trait: 'look:light' }]] as any) assert.equal((await call(bob, m, `/api/businesses/${org}/${u}`, b)).statusCode, 404, `${m} ${u}`);
  assert.ok((await view()).length > 0, 'Bob could not forget Amy\'s');
});
test('the helpers: unknown businesses start on the rich look; labels come only from our own lists', () => {
  assert.equal(suggestLook(EMPTY_TASTE), 'classic'); assert.deepEqual(avoidLayouts(EMPTY_TASTE), []); assert.equal(traitLabel('festival:holi'), 'Holi posts'); assert.equal(traitLabel('format:hack'), null);
  assert.equal(suggestLook({ rows: [{ trait: 'look:classic', likes: 0, dislikes: 0, rule: 'avoid' }, { trait: 'look:night', likes: 1, dislikes: 0, rule: null }] }), 'night'); assert.deepEqual(avoidLayouts({ rows: [{ trait: 'layout:arch', likes: 0, dislikes: 1, rule: null }] }), ['arch']);
});
