// NAT-2, NAT-4, NAT-5, D22, DSN-1 to DSN-7. Festival designs are drawn by our own code from a real photo: no AI, nothing counted against the AI allowance.
import test, { after, before } from 'node:test'; import assert from 'node:assert/strict'; import type { FastifyInstance } from 'fastify'; import sharp from 'sharp';
import { buildApp } from '../src/app.ts'; import type { Config } from '../src/config.ts'; import { openDb, type Db } from '../src/db.ts'; import { renderDesign, palette, SIZE_FOR_POST, layoutName, LAYOUT_NAMES } from '../src/design.ts'; import { FESTIVALS, FESTIVAL_IDS } from '../src/festivals.ts';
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
const spec = (o: any = {}) => ({ festival: 'diwali', look: 'classic', format: 'feed', media_id: mediaId, ...o });
const dims = async (dataUrl: string) => { const m = await sharp(Buffer.from(dataUrl.split(',')[1], 'base64')).metadata(); return [m.width, m.height]; };

test('the preview shows the customer\'s own photo in the frame, at the right size, with no AI and no allowance used', async () => {
  const r = await call(amy, 'POST', `/api/businesses/${amyOrg}/designs/preview`, spec()); assert.equal(r.statusCode, 200);
  const img = r.json().image as string; assert.match(img, /^data:image\/jpeg;base64,/); assert.deepEqual(await dims(img), [540, 675]);
  const [red, g, b] = await px(img, 270, 330); assert.ok(red > 190 && g < 60 && b < 60, `the middle of the frame is the red photo, got ${red},${g},${b}`);
  const [br] = await px(img, 8, 8); assert.ok(br < 140, 'the corner is the dark festive background');
  for (const f of ['story', 'reel']) assert.deepEqual(await dims((await call(amy, 'POST', `/api/businesses/${amyOrg}/designs/preview`, spec({ format: f }))).json().image), [540, 960], f + ' is shown 9:16');
  const used = await db.asService(q => q('select (select count(*)::int from usage_ledger) l, (select count(*)::int from usage_allowances) a')); assert.deepEqual([used[0].l, used[0].a], [0, 0]);
});
test('the business name and tagline come from the business itself, and cannot be typed in or mixed up with another business', async () => {
  const prev = async (t: string, o: string, extra: any = {}) => (await call(t, 'POST', `/api/businesses/${o}/designs/preview`, spec(o === amyOrg ? extra : { ...extra, media_id: bobMedia }))).json().image as string;
  const base = await prev(amy, amyOrg); assert.equal(await prev(amy, amyOrg, { name: 'Other Company', subline: 'Other tagline', headline: 'Shubh Deepavali' }), base, 'typed-in names and greetings are ignored');
  assert.equal((await call(amy, 'PATCH', `/api/businesses/${amyOrg}`, { tagline: 'Made with care' })).statusCode, 200); const withTag = await prev(amy, amyOrg); assert.notEqual(withTag, base, 'the saved tagline is drawn');
  assert.equal((await call(amy, 'GET', `/api/businesses/${amyOrg}`)).json().tagline, 'Made with care'); assert.equal((await call(amy, 'PATCH', `/api/businesses/${amyOrg}`, { tagline: 'x'.repeat(71) })).statusCode, 400);
  assert.equal((await call(bob, 'PATCH', `/api/businesses/${amyOrg}`, { tagline: 'Hacked' })).statusCode, 404);
  await call(amy, 'PATCH', `/api/businesses/${amyOrg}`, { tagline: '' }); assert.equal(await prev(amy, amyOrg), base, 'no tagline means no second line');
  assert.notEqual(await prev(bob, bobOrg), base, 'another business draws its own name');
});
test('DSN-6: each business has its own theme colour, so the same template looks different for two businesses', async () => {
  const prev = async (t: string, o: string, m: string) => (await call(t, 'POST', `/api/businesses/${o}/designs/preview`, spec({ media_id: m }))).json().image as string;
  const own = await prev(amy, amyOrg, mediaId); assert.equal((await call(amy, 'PATCH', `/api/businesses/${amyOrg}`, { theme_colour: '#7b4a22' })).statusCode, 200);
  assert.equal((await call(bob, 'PATCH', `/api/businesses/${bobOrg}`, { theme_colour: '#1f4fd1' })).statusCode, 200);
  const brown = await prev(amy, amyOrg, mediaId), blue = await prev(bob, bobOrg, bobMedia); assert.notEqual(brown, own, 'a saved colour changes the design');
  const [r1, , b1] = await px(brown, 8, 200), [r2, , b2] = await px(blue, 8, 200); assert.ok(r1 > b1, `brown background is warm: ${r1},${b1}`); assert.ok(b2 > r2, `blue background is cool: ${r2},${b2}`);
  for (const bad of ['blue', '#12345', '#gggggg', 'url(x)']) assert.equal((await call(amy, 'PATCH', `/api/businesses/${amyOrg}`, { theme_colour: bad })).statusCode, 400, bad);
  assert.equal((await call(bob, 'PATCH', `/api/businesses/${amyOrg}`, { theme_colour: '#000000' })).statusCode, 404);
  const o = (await call(amy, 'GET', `/api/businesses/${amyOrg}/designs/options`)).json(); assert.equal(o.theme_colour, '#7b4a22'); assert.equal(o.festivals.length, 16); assert.deepEqual(o.size_for_post, SIZE_FOR_POST);
  assert.equal((await call(bob, 'GET', `/api/businesses/${amyOrg}/designs/options`)).statusCode, 404);
  assert.equal((await call(amy, 'PATCH', `/api/businesses/${amyOrg}`, { theme_colour: '' })).statusCode, 200); assert.equal(await prev(amy, amyOrg, mediaId), own, 'clearing the colour goes back to the festival colours');
  await call(amy, 'PATCH', `/api/businesses/${amyOrg}`, { theme_colour: '#7b4a22' });
});
test('DSN-5: greetings are fixed English, and all 16 festivals draw at Post and Story size', async () => {
  assert.equal(FESTIVALS.length, 16); for (const f of FESTIVALS) assert.ok(/^[\x20-\x7e]+$/.test(f.greeting), `${f.id} greeting is plain English: ${f.greeting}`);
  assert.equal(FESTIVALS.find(f => f.id === 'diwali')!.greeting, 'Happy Diwali');
  for (const f of FESTIVALS) for (const format of ['feed', 'story'] as const) { const b = await renderDesign({ festival: f.id, look: 'classic', format, subline: 'Tag', name: 'X', brand: null }, photo, { width: 360 }); const m = await sharp(b).metadata(); assert.deepEqual([m.width, m.height], [360, format === 'feed' ? 450 : 640], f.id); }
  const s = { festival: 'diwali', look: 'classic', format: 'feed', subline: '', name: 'X', brand: null } as const;
  const a = await renderDesign(s, photo, { width: 400 }), a2 = await renderDesign(s, photo, { width: 400 }); assert.ok(a.equals(a2), 'the same design draws the same way');
  assert.ok(!a.equals(await renderDesign({ ...s, festival: 'holi' }, photo, { width: 400 }))); assert.ok(!a.equals(await renderDesign({ ...s, name: 'Y' }, photo, { width: 400 })));
  for (const look of ['classic', 'night', 'light'] as const) assert.notDeepEqual(palette('diwali', look, '#1f4fd1'), palette('diwali', look, null));
});
test('DSN-7: a Post is 1080x1350, a Story 1080x1920, and a Reel is an 8 second 1080x1920 video; the post type decides the size', async () => {
  assert.deepEqual(SIZE_FOR_POST, { image: 'feed', carousel: 'feed', story: 'story', reel: 'reel' });
  const save = async (o: any = {}) => { const r = await call(amy, 'POST', `/api/businesses/${amyOrg}/designs`, spec(o)); assert.equal(r.statusCode, 200, r.body); return r.json(); };
  const find = async (id: string) => (await call(amy, 'GET', `/api/businesses/${amyOrg}/media?designs=1`)).json().items.find((x: any) => x.id === id);
  const post = await save(), pi = await find(post.id); assert.deepEqual([pi.media_type, pi.width, pi.height], ['image', 1080, 1350]); assert.match(pi.original_name, /^Post design: Happy Diwali/); assert.equal((await save()).duplicate, true, 'the same design is not stored twice');
  const story = await find((await save({ format: 'story' })).id); assert.deepEqual([story.media_type, story.width, story.height], ['image', 1080, 1920]); assert.match(story.original_name, /^Story design/);
  const reel = await find((await save({ format: 'reel', festival: 'holi' })).id); assert.deepEqual([reel.media_type, reel.width, reel.height], ['video', 1080, 1920]); assert.ok(reel.duration_ms >= 7500 && reel.duration_ms <= 8500, 'about 8 seconds: ' + reel.duration_ms); assert.match(reel.original_name, /^Reel design: Happy Holi/);
});
test('checks: known festival, look and size only; nobody can use another business\'s photo or business', async () => {
  const bad = (o: any, code = 400) => call(amy, 'POST', `/api/businesses/${amyOrg}/designs/preview`, spec(o)).then(r => assert.equal(r.statusCode, code, JSON.stringify(o)));
  await bad({ festival: 'weekend' }); await bad({ look: 'neon' }); await bad({ format: 'banner' }); await bad({ media_id: 'nope' });
  assert.equal((await call(bob, 'POST', `/api/businesses/${amyOrg}/designs/preview`, spec())).statusCode, 404, 'Bob cannot use Amy\'s business');
  const mine = await call(bob, 'POST', `/api/businesses/${bobOrg}/designs/preview`, spec()); assert.equal(mine.statusCode, 400, 'Amy\'s photo is not in Bob\'s library'); assert.match(mine.json().message, /choose a photo/);
  assert.equal((await call(bob, 'POST', `/api/businesses/${amyOrg}/designs`, spec())).statusCode, 404);
});
test('DSN-8: each business gets its own order of four layouts, so two businesses do not look alike and neighbouring festivals differ', async () => {
  const seeds = ['Tajdaar Handicrafts|#7b4a22', 'Lebras Studio|#1f4fd1', 'Puritanical Healthcare|', 'Amy Brass|#ff0000', 'Bob Leather|#00aa00'];
  for (const sd of seeds) { assert.equal(layoutName(sd, 'diwali'), layoutName(sd, 'diwali'), 'stable'); for (let i = 0; i + 4 <= FESTIVAL_IDS.length; i++) assert.equal(new Set(FESTIVAL_IDS.slice(i, i + 4).map(f => layoutName(sd, f))).size, 4, `four in a row differ for ${sd}`); }
  assert.ok(new Set(seeds.map(sd => seeds.map(() => 0) && FESTIVAL_IDS.map(f => layoutName(sd, f)).join())).size >= 4, 'the businesses get different orders');
  assert.notEqual(layoutName(seeds[0], 'holi'), layoutName(seeds[1], 'holi') === layoutName(seeds[0], 'holi') ? layoutName(seeds[1], 'holi') : 'x');
  for (const l of LAYOUT_NAMES) { const sd = seeds.find(x => FESTIVAL_IDS.some(f => layoutName(x, f) === l))!; const f = FESTIVAL_IDS.find(f => layoutName(sd, f) === l)!; for (const format of ['feed', 'story'] as const) { const m = await sharp(await renderDesign({ festival: f, look: 'classic', format, subline: 'Tag', name: 'X', brand: null, seed: sd }, photo, { width: 300 })).metadata(); assert.equal(m.height, format === 'feed' ? 375 : 533, l); } }
  const o = (await call(amy, 'GET', `/api/businesses/${amyOrg}/designs/options`)).json(); assert.ok(o.festivals.every((f: any) => LAYOUT_NAMES.includes(f.layout)));
});
test('FCL-1: the upcoming list counts from today\'s real date in the business\'s time zone and is private to the business', async () => {
  const r = await call(amy, 'GET', `/api/businesses/${amyOrg}/festivals/upcoming?days=400`); assert.equal(r.statusCode, 200); const b = r.json();
  assert.match(b.today, /^\d{4}-\d{2}-\d{2}$/); assert.ok(Math.abs(Date.parse(b.today) - Date.now()) < 2 * 86400000, 'today is the real date'); assert.ok(b.items.length >= 14, 'a whole year of festivals: ' + b.items.length);
  assert.ok(b.items.every((f: any) => f.date >= b.today && f.in_days >= 0 && FESTIVAL_IDS.includes(f.id) && f.greeting.startsWith('') && LAYOUT_NAMES.includes(f.layout))); assert.deepEqual(b.items.map((f: any) => f.date), [...b.items.map((f: any) => f.date)].sort());
  assert.equal((await call(amy, 'GET', `/api/businesses/${amyOrg}/festivals/upcoming?days=9999`)).statusCode, 400);
  assert.equal((await call(bob, 'GET', `/api/businesses/${amyOrg}/festivals/upcoming`)).statusCode, 404);
});
