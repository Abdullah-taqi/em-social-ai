// NAT-2, NAT-4, NAT-5, D22. Festival designs are drawn by our own code from a real photo: no AI, nothing counted against the AI allowance.
import test, { after, before } from 'node:test'; import assert from 'node:assert/strict'; import type { FastifyInstance } from 'fastify'; import sharp from 'sharp';
import { buildApp } from '../src/app.ts'; import type { Config } from '../src/config.ts'; import { openDb, type Db } from '../src/db.ts'; import { renderDesign } from '../src/design.ts';
const cfg: Config = { mode: 'local', production: false, port: 0, dataDir: '', databaseUrl: process.env.TEST_DATABASE_URL, appUrl: 'https://app.example.test', localSecret: 'test' };
let app: FastifyInstance, db: Db, photo: Buffer, amy: string, bob: string, amyOrg: string, bobOrg: string, mediaId: string, bobMedia: string;
const call = (t: string, method: string, url: string, payload?: any) => app.inject({ method: method as any, url, payload, headers: { authorization: 'Bearer ' + t } });
const px = async (dataUrl: string, x: number, y: number) => { const { data, info } = await sharp(Buffer.from(dataUrl.split(',')[1], 'base64')).raw().toBuffer({ resolveWithObject: true }); const i = (y * info.width + x) * info.channels; return [data[i], data[i + 1], data[i + 2]]; };
before(async () => { db = await openDb(cfg); app = await buildApp(cfg, db, { rateLimit: 10000, ai: null });
  photo = await sharp({ create: { width: 1200, height: 1200, channels: 3, background: { r: 220, g: 20, b: 20 } } }).jpeg({ quality: 95 }).toBuffer();   // a plain red test picture
  const su = async (e: string) => (await app.inject({ method: 'POST', url: '/api/local/signup', payload: { email: e, password: 'password-1', name: 'o' } })).json().token as string;
  amy = await su('dz1@example.test'); bob = await su('dz2@example.test'); for (const t of [amy, bob]) await call(t, 'GET', '/api/me');
  const mk = async (t: string, n: string) => (await call(t, 'POST', '/api/businesses', { name: n, products: 'x', region: 'r', country: 'c', goal: 'sales' })).json().id as string;
  amyOrg = await mk(amy, 'Amy Brass'); bobOrg = await mk(bob, 'Bob Leather');
  mediaId = (await app.inject({ method: 'POST', url: `/api/businesses/${amyOrg}/media?name=red.jpg&rights=1`, payload: photo, headers: { authorization: 'Bearer ' + amy, 'content-type': 'image/jpeg' } })).json().id;
  bobMedia = (await app.inject({ method: 'POST', url: `/api/businesses/${bobOrg}/media?name=red.jpg&rights=1`, payload: photo, headers: { authorization: 'Bearer ' + bob, 'content-type': 'image/jpeg' } })).json().id; });
after(async () => { await app.close(); await db.close(); });
const spec = (o: any = {}) => ({ template: 'diwali', palette: 'maroon', format: 'feed', headline: 'Happy Diwali', media_id: mediaId, ...o });

test('the preview shows the customer\'s own photo in the frame, at the right size, with no AI and no allowance used', async () => {
  const r = await call(amy, 'POST', `/api/businesses/${amyOrg}/designs/preview`, spec()); assert.equal(r.statusCode, 200);
  const img = r.json().image as string; assert.match(img, /^data:image\/jpeg;base64,/);
  const m = await sharp(Buffer.from(img.split(',')[1], 'base64')).metadata(); assert.deepEqual([m.width, m.height], [540, 675]);
  const [red, g, b] = await px(img, 270, 330); assert.ok(red > 190 && g < 60 && b < 60, `the middle of the frame is the red photo, got ${red},${g},${b}`);
  const [br] = await px(img, 8, 8); assert.ok(br < 120, 'the corner is the dark festive background');
  const story = await call(amy, 'POST', `/api/businesses/${amyOrg}/designs/preview`, spec({ format: 'story', headline: 'शुभ दीपावली' })); assert.equal(story.statusCode, 200);
  const sm = await sharp(Buffer.from(story.json().image.split(',')[1], 'base64')).metadata(); assert.deepEqual([sm.width, sm.height], [540, 960]);
  const used = await db.asService(q => q('select (select count(*)::int from usage_ledger) l, (select count(*)::int from usage_allowances) a')); assert.deepEqual([used[0].l, used[0].a], [0, 0]);
});
test('the business name and tagline come from the business itself, and cannot be typed in or mixed up with another business', async () => {
  const prev = async (t: string, o: string, extra: any = {}) => (await call(t, 'POST', `/api/businesses/${o}/designs/preview`, spec(o === amyOrg ? extra : { ...extra, media_id: bobMedia }))).json().image as string;
  const base = await prev(amy, amyOrg); assert.equal(await prev(amy, amyOrg, { name: 'Other Company', subline: 'Other tagline' }), base, 'typed-in names are ignored');
  assert.equal((await call(amy, 'PATCH', `/api/businesses/${amyOrg}`, { tagline: 'Made with care' })).statusCode, 200); const withTag = await prev(amy, amyOrg); assert.notEqual(withTag, base, 'the saved tagline is drawn');
  assert.equal((await call(amy, 'GET', `/api/businesses/${amyOrg}`)).json().tagline, 'Made with care'); assert.equal((await call(amy, 'PATCH', `/api/businesses/${amyOrg}`, { tagline: 'x'.repeat(71) })).statusCode, 400);
  assert.equal((await call(bob, 'PATCH', `/api/businesses/${amyOrg}`, { tagline: 'Hacked' })).statusCode, 404);
  await call(amy, 'PATCH', `/api/businesses/${amyOrg}`, { tagline: '' }); assert.equal(await prev(amy, amyOrg), base, 'no tagline means no second line');
  assert.notEqual(await prev(bob, bobOrg), base, 'another business draws its own name');
});
test('words are drawn by our code: changing them changes the picture, the same words give the same picture, Hindi is drawn', async () => {
  const s = { template: 'diwali', palette: 'midnight', format: 'feed', headline: 'Happy Diwali', subline: '', name: 'X' } as const;
  const a = await renderDesign(s, photo, { width: 400 }), a2 = await renderDesign(s, photo, { width: 400 }), b = await renderDesign({ ...s, headline: 'Happy Holi' }, photo, { width: 400 }), none = await renderDesign({ ...s, headline: '' }, photo, { width: 400 });
  assert.ok(a.equals(a2), 'the same design draws the same way'); assert.ok(!a.equals(b)); assert.ok(!a.equals(none));
  const hi = await renderDesign({ ...s, headline: 'शुभ दीपावली' }, photo, { width: 400 }), lat = await renderDesign({ ...s, headline: 'XXXXXXXXXXXX' }, photo, { width: 400 }); assert.ok(!hi.equals(none) && !hi.equals(lat));
});
test('saving puts the finished design in Media at full size; a second save of the same design is not stored twice', async () => {
  const r = await call(amy, 'POST', `/api/businesses/${amyOrg}/designs`, spec()); assert.equal(r.statusCode, 200); const { id, duplicate } = r.json(); assert.equal(duplicate, false);
  const list = (await call(amy, 'GET', `/api/businesses/${amyOrg}/media`)).json(); const it = list.items.find((x: any) => x.id === id);
  assert.deepEqual([it.media_type, it.width, it.height], ['image', 1080, 1350]); assert.match(it.original_name, /^Post design: Happy Diwali/);
  assert.equal((await call(amy, 'POST', `/api/businesses/${amyOrg}/designs`, spec())).json().duplicate, true);
  const st = (await call(amy, 'POST', `/api/businesses/${amyOrg}/designs`, spec({ format: 'story' }))).json(); const li = (await call(amy, 'GET', `/api/businesses/${amyOrg}/media`)).json().items.find((x: any) => x.id === st.id); assert.deepEqual([li.width, li.height], [1080, 1920]);
});
test('checks: greeting required and short, known colours, and nobody can use another business\'s photo or business', async () => {
  const bad = (o: any, code = 400) => call(amy, 'POST', `/api/businesses/${amyOrg}/designs/preview`, spec(o)).then(r => assert.equal(r.statusCode, code, JSON.stringify(o)));
  await bad({ headline: '' }); await bad({ headline: 'x'.repeat(41) }); await bad({ palette: 'neon' }); await bad({ format: 'banner' }); await bad({ media_id: 'nope' });
  assert.equal((await call(bob, 'POST', `/api/businesses/${amyOrg}/designs/preview`, spec())).statusCode, 404, 'Bob cannot use Amy\'s business');
  const mine = await call(bob, 'POST', `/api/businesses/${bobOrg}/designs/preview`, spec()); assert.equal(mine.statusCode, 400, 'Amy\'s photo is not in Bob\'s library'); assert.match(mine.json().message, /choose a photo/);
  assert.equal((await call(bob, 'POST', `/api/businesses/${amyOrg}/designs`, spec())).statusCode, 404);
});
