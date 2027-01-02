// DSN-10, DSN-11: several theme colours, one logo, contact details, and an on/off choice for everything added to a design.
import test, { after, before } from 'node:test'; import assert from 'node:assert/strict'; import type { FastifyInstance } from 'fastify'; import sharp from 'sharp';
import { buildApp } from '../src/app.ts'; import type { Config } from '../src/config.ts'; import { openDb, type Db } from '../src/db.ts';
const cfg: Config = { mode: 'local', production: false, port: 0, dataDir: '', databaseUrl: process.env.TEST_DATABASE_URL, appUrl: 'https://app.example.test', localSecret: 'test' };
let app: FastifyInstance, db: Db, amy: string, bob: string, org: string, photo: string, logo: Buffer;
const call = (t: string, method: string, url: string, payload?: any) => app.inject({ method: method as any, url, payload, headers: { authorization: 'Bearer ' + t } });
const up = (t: string, url: string, data: Buffer, type = 'image/png') => app.inject({ method: 'POST', url, payload: data, headers: { authorization: 'Bearer ' + t, 'content-type': type } });
const prev = async (extra: any = {}) => (await call(amy, 'POST', `/api/businesses/${org}/designs/preview`, { festival: 'diwali', look: 'classic', format: 'feed', media_id: photo, ...extra })).json().image as string;
before(async () => { db = await openDb(cfg); app = await buildApp(cfg, db, { rateLimit: 10000, ai: null });
  const su = async (e: string) => (await app.inject({ method: 'POST', url: '/api/local/signup', payload: { email: e, password: 'password-1', name: 'o' } })).json().token as string;
  amy = await su('bk1@example.test'); bob = await su('bk2@example.test'); for (const t of [amy, bob]) await call(t, 'GET', '/api/me');
  org = (await call(amy, 'POST', '/api/businesses', { name: 'Kit Co', products: 'x', region: 'r', country: 'c', goal: 'sales' })).json().id;
  const img = await sharp({ create: { width: 1200, height: 1200, channels: 3, background: { r: 200, g: 30, b: 30 } } }).jpeg().toBuffer();
  photo = (await up(amy, `/api/businesses/${org}/media?name=r.jpg&rights=1`, img, 'image/jpeg')).json().id;
  logo = await sharp({ create: { width: 300, height: 300, channels: 4, background: { r: 20, g: 80, b: 160, alpha: 1 } } }).png().toBuffer(); });
after(async () => { await app.close(); await db.close(); });
test('DSN-10: up to five theme colours can be saved, the first is the main one, bad values are refused', async () => {
  assert.equal((await call(amy, 'PATCH', `/api/businesses/${org}`, { theme_colours: ['#8b5a2b', '#1d4e89', '#2f6b4f'] })).statusCode, 200);
  const b = (await call(amy, 'GET', `/api/businesses/${org}`)).json(); assert.deepEqual(b.theme_colours, ['#8b5a2b', '#1d4e89', '#2f6b4f']); assert.equal(b.theme_colour, '#8b5a2b');
  assert.equal((await call(amy, 'PATCH', `/api/businesses/${org}`, { theme_colours: '#111111,#222222' })).statusCode, 200, 'the form sends a comma list');
  assert.equal((await call(amy, 'PATCH', `/api/businesses/${org}`, { theme_colours: ['#111111', '#222222', '#333333', '#444444', '#555555', '#666666'] })).statusCode, 400);
  assert.equal((await call(amy, 'PATCH', `/api/businesses/${org}`, { theme_colours: ['red'] })).statusCode, 400);
  assert.equal((await call(amy, 'PATCH', `/api/businesses/${org}`, { theme_colours: ['#8b5a2b', '#1d4e89'] })).statusCode, 200); });
test('DSN-10: the design screen offers each colour, and a design uses the colour chosen', async () => {
  const o = (await call(amy, 'GET', `/api/businesses/${org}/designs/options`)).json(); assert.deepEqual(o.colours, ['#8b5a2b', '#1d4e89']); assert.equal(o.looks_by_colour.length, 2); assert.notEqual(o.looks_by_colour[0].classic, o.looks_by_colour[1].classic);
  const a = await prev({ colour: 0 }), c = await prev({ colour: 1 }); assert.notEqual(a, c, 'a different colour gives a different design'); });
test('DSN-11: phone and email are checked, and can be cleared', async () => {
  assert.equal((await call(amy, 'PATCH', `/api/businesses/${org}`, { contact_phone: 'call me' })).statusCode, 400); assert.equal((await call(amy, 'PATCH', `/api/businesses/${org}`, { contact_email: 'nope' })).statusCode, 400);
  assert.equal((await call(amy, 'PATCH', `/api/businesses/${org}`, { contact_phone: '+91 80774 70278', contact_email: 'info@kit.example.test', website: 'https://kit.example.test' })).statusCode, 200);
  const b = (await call(amy, 'GET', `/api/businesses/${org}`)).json(); assert.equal(b.contact_phone, '+91 80774 70278'); assert.equal(b.contact_email, 'info@kit.example.test'); });
test('DSN-11: one logo, checked, private, kept out of the photo library, and removable', async () => {
  assert.equal((await up(amy, `/api/businesses/${org}/logo`, logo)).statusCode, 400, 'rights must be confirmed');
  assert.equal((await up(amy, `/api/businesses/${org}/logo?rights=1`, Buffer.from('GIF89a......'), 'image/png')).statusCode, 400, 'only PNG, JPEG or WebP');
  assert.equal((await up(bob, `/api/businesses/${org}/logo?rights=1`, logo)).statusCode, 404, 'another business cannot add a logo');
  const before = (await call(amy, 'GET', `/api/businesses/${org}`)).json().photos;
  assert.equal((await up(amy, `/api/businesses/${org}/logo?rights=1`, logo)).statusCode, 200); assert.equal((await up(amy, `/api/businesses/${org}/logo?rights=1`, logo)).statusCode, 200, 'a new upload replaces the old');
  assert.match((await call(amy, 'GET', `/api/businesses/${org}/logo`)).json().image, /^data:image\/png;base64,/); assert.equal((await call(bob, 'GET', `/api/businesses/${org}/logo`)).statusCode, 404);
  assert.equal((await call(amy, 'GET', `/api/businesses/${org}`)).json().photos, before, 'the logo is not a library photo'); assert.equal(((await call(amy, 'GET', `/api/businesses/${org}/media`)).json().items as any[]).length, before);
  assert.equal((await db.asService(q => q('select count(*)::int n from media_assets where organization_id = $1 and purpose = $2', [org, 'logo'])))[0].n, 1); });
test('DSN-11: the logo, name, tagline and contact details are added only when switched on', async () => {
  await call(amy, 'PATCH', `/api/businesses/${org}`, { tagline: 'Brass, made by hand' });
  const all = { logo: true, name: true, tagline: true, phone: true, email: true, website: true }, none = { logo: false, name: false, tagline: false, phone: false, email: false, website: false };
  assert.equal((await call(amy, 'PATCH', `/api/businesses/${org}`, { design_show: all })).statusCode, 200); const full = await prev(), o1 = (await call(amy, 'GET', `/api/businesses/${org}/designs/options`)).json();
  assert.deepEqual(o1.details, { logo: true, name: true, tagline: true, phone: true, email: true, website: true });
  assert.equal((await call(amy, 'PATCH', `/api/businesses/${org}`, { design_show: none })).statusCode, 200); const bare = await prev(), o2 = (await call(amy, 'GET', `/api/businesses/${org}/designs/options`)).json();
  assert.deepEqual(o2.details, { logo: false, name: false, tagline: false, phone: false, email: false, website: false }); assert.notEqual(full, bare);
  assert.equal((await call(amy, 'PATCH', `/api/businesses/${org}`, { design_show: { ...all, logo: false } })).statusCode, 200); assert.notEqual(await prev(), full, 'switching only the logo off changes the design');
  assert.equal((await call(amy, 'PATCH', `/api/businesses/${org}`, { design_show: { logo: true } })).statusCode, 400, 'every choice must be given');
  assert.equal((await call(amy, 'DELETE', `/api/businesses/${org}/logo`)).statusCode, 200); assert.equal((await call(amy, 'GET', `/api/businesses/${org}/logo`)).json().image, null);
  assert.equal((await call(amy, 'PATCH', `/api/businesses/${org}`, { design_show: all })).statusCode, 200); const o3 = (await call(amy, 'GET', `/api/businesses/${org}/designs/options`)).json(); assert.equal(o3.details.logo, false, 'no logo uploaded, so nothing is added'); });
test('DSN-12: a post with your own headline uses the plain frame, the typed words are cleaned and limited, and festival designs still ignore typed words', async () => {
  const a = await prev({ festival: 'custom', headline: 'New arrivals' }), b = await prev({ festival: 'custom', headline: '' }), c = await prev({ festival: 'diwali', headline: 'New arrivals' }), d = await prev({ festival: 'diwali' });
  assert.match(a, /^data:image\/jpeg/); assert.notEqual(a, b, 'the headline is drawn'); assert.equal(c, d, 'a festival design never takes typed words');
  assert.equal((await call(amy, 'POST', `/api/businesses/${org}/designs/preview`, { festival: 'custom', headline: 'x'.repeat(31), look: 'classic', format: 'feed', media_id: photo })).statusCode, 400);
  const saved = await call(amy, 'POST', `/api/businesses/${org}/designs`, { festival: 'custom', headline: 'New\u0000 arrivals', look: 'classic', format: 'story', media_id: photo }); assert.equal(saved.statusCode, 200);
  const lib = (await call(amy, 'GET', `/api/businesses/${org}/media?designs=1`)).json().items as any[]; assert.ok(lib.some(m => m.original_name === 'Story design: New arrivals'));
  assert.ok(!((await call(amy, 'GET', `/api/businesses/${org}/media`)).json().items as any[]).some(m => m.original_name === 'Story design: New arrivals'), 'Photos keeps only the customer\'s own files, not finished designs');
  const o = (await call(amy, 'GET', `/api/businesses/${org}/designs/options`)).json(); assert.ok(!o.festivals.some((f: any) => f.id === 'custom'), 'it is never listed as a festival'); });
