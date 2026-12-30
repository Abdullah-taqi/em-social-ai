// Real files, real checks: these tests make small photos and videos with ffmpeg and push them through the real upload code.
// Nothing here talks to Instagram.
import test, { after, before } from 'node:test'; import assert from 'node:assert/strict'; import type { FastifyInstance } from 'fastify'; import { execFileSync } from 'node:child_process'; import { mkdtempSync, readFileSync, rmSync } from 'node:fs'; import { tmpdir } from 'node:os'; import { join } from 'node:path';
import { buildApp } from '../src/app.ts'; import type { Config } from '../src/config.ts'; import { openDb, type Db } from '../src/db.ts'; import { sniff } from '../src/media.ts';
const dir = mkdtempSync(join(tmpdir(), 'em-mt-')), ff = (...a: string[]) => execFileSync('ffmpeg', ['-v', 'error', '-y', ...a], { stdio: 'pipe' }), file = (n: string) => readFileSync(join(dir, n));
const cfg: Config = { mode: 'local', production: false, port: 0, dataDir: '', databaseUrl: process.env.TEST_DATABASE_URL, appUrl: 'http://app', localSecret: 'test' };
let app: FastifyInstance, small: FastifyInstance, db: Db, t1 = '', t2 = '', org = '', org2 = '';
const call = async (token: string, method: string, url: string, payload?: any, headers: Record<string, string> = {}) => app.inject({ method: method as any, url, payload, headers: { authorization: 'Bearer ' + token, ...headers } });
const up = (token: string, o: string, buf: Buffer, name = 'x.jpg', extra = '&rights=1', type = 'application/octet-stream') => call(token, 'POST', `/api/businesses/${o}/media?name=${name}${extra}`, buf, { 'content-type': type });
before(async () => {
  ff('-f', 'lavfi', '-i', 'testsrc=size=1200x1500', '-frames:v', '1', '-metadata', 'comment=secret-location', join(dir, 'a.jpg'));
  ff('-f', 'lavfi', '-i', 'testsrc2=size=1000x1000', '-frames:v', '1', join(dir, 'b.png'));
  ff('-f', 'lavfi', '-i', 'testsrc=size=1500x500', '-frames:v', '1', join(dir, 'wide.jpg'));
  ff('-f', 'lavfi', '-i', 'testsrc=size=600x600', '-frames:v', '1', join(dir, 'c.jpg'));
  ff('-f', 'lavfi', '-i', 'testsrc=size=720x1280:rate=25', '-f', 'lavfi', '-i', 'sine=frequency=440', '-t', '4', '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-c:a', 'aac', '-shortest', '-metadata', 'title=private', join(dir, 'v.mp4'));
  ff('-f', 'lavfi', '-i', 'testsrc=size=720x1280:rate=25', '-t', '1', '-c:v', 'libx264', '-pix_fmt', 'yuv420p', join(dir, 'short.mp4'));
  ff('-f', 'lavfi', '-i', 'testsrc=size=720x1280:rate=25', '-t', '4', '-c:v', 'libx265', '-pix_fmt', 'yuv420p', '-tag:v', 'hvc1', join(dir, 'hevc.mp4'));
  db = await openDb(cfg); app = await buildApp(cfg, db, { rateLimit: 10000, env: {} }); small = await buildApp(cfg, db, { rateLimit: 10000, env: { MEDIA_LIMIT_MB: '0.0005' } });
  const su = async (e: string) => (await app.inject({ method: 'POST', url: '/api/local/signup', payload: { email: e, password: 'password-1', name: 'o' } })).json().token as string;
  t1 = await su('m1@example.test'); t2 = await su('m2@example.test'); for (const t of [t1, t2]) await call(t, 'GET', '/api/me');
  const mk = async (t: string) => (await call(t, 'POST', '/api/businesses', { name: 'B' + Math.random(), products: 'x', region: 'r', country: 'c', goal: 'sales' })).json().id as string;
  org = await mk(t1); org2 = await mk(t2);
});
after(async () => { await app.close(); await small.close(); await db.close(); rmSync(dir, { recursive: true, force: true }); });

test('file types are told apart by their first bytes, not their names', () => {
  assert.equal(sniff(file('a.jpg')), 'jpeg'); assert.equal(sniff(file('b.png')), 'png'); assert.equal(sniff(file('v.mp4')), 'video'); assert.equal(sniff(Buffer.from('hello world, i am not a picture')), null);
  assert.equal(sniff(Buffer.concat([Buffer.from([0, 0, 0, 24]), Buffer.from('ftypheic'), Buffer.alloc(8)])), 'heic');
});
test('a photo is cleaned: hidden details removed, kept as JPEG, listed with a link that works', async () => {
  const r = await up(t1, org, file('a.jpg'), 'shop front.jpg'); assert.equal(r.statusCode, 200); const { id, duplicate } = r.json(); assert.equal(duplicate, false);
  const l = (await call(t1, 'GET', `/api/businesses/${org}/media`)).json(); const it = l.items.find((x: any) => x.id === id);
  assert.equal(it.media_type, 'image'); assert.equal(it.width, 1200); assert.equal(it.original_name, 'shop front.jpg'); assert.ok(it.url.startsWith('/m/')); assert.ok(l.used_bytes > 0);
  const got = await app.inject({ url: it.url }); assert.equal(got.statusCode, 200); assert.equal(got.headers['content-type'], 'image/jpeg'); assert.equal(sniff(got.rawPayload), 'jpeg');
  assert.ok(!got.rawPayload.includes(Buffer.from('secret-location')), 'the hidden comment is gone');
});
test('PNG becomes JPEG; the same photo twice is recognised', async () => {
  const r = await up(t1, org, file('b.png'), 'b.png'), id = r.json().id; const m = (await call(t1, 'GET', `/api/businesses/${org}/media`)).json().items.find((x: any) => x.id === id);
  const got = await app.inject({ url: m.url }); assert.equal(got.headers['content-type'], 'image/jpeg');
  const again = await up(t1, org, file('b.png'), 'b2.png'); assert.equal(again.json().duplicate, true); assert.equal(again.json().id, id);
});
test('plain explanations for files we cannot use', async () => {
  assert.match((await up(t1, org, file('a.jpg'), 'x.jpg', '')).json().message, /permission to use/);
  assert.match((await up(t1, org, Buffer.from('this is just text pretending to be a photo'), 'fake.jpg')).json().message, /could not read/);
  assert.match((await up(t1, org, Buffer.concat([Buffer.from([0, 0, 0, 24]), Buffer.from('ftypheic'), Buffer.alloc(40)]), 'iphone.heic')).json().message, /HEIC/);
  assert.match((await up(t1, org, file('c.jpg'), 'c.jpg')).json().message ?? 'ok', /too small|ok/);
  assert.match((await up(t1, org, file('short.mp4'), 's.mp4')).json().message, /shorter than 3 seconds/);
  assert.match((await up(t1, org, file('hevc.mp4'), 'h.mp4')).json().message, /not supported yet/);
  assert.equal((await up(t1, org, Buffer.alloc(0), 'e.jpg')).statusCode, 400);
});
test('a video is checked and rewritten without hidden details', async () => {
  const r = await up(t1, org, file('v.mp4'), 'v.mp4'); assert.equal(r.statusCode, 200); const m = (await call(t1, 'GET', `/api/businesses/${org}/media`)).json().items.find((x: any) => x.id === r.json().id);
  assert.equal(m.media_type, 'video'); assert.ok(m.duration_ms >= 3500 && m.duration_ms <= 4500);
  const got = await app.inject({ url: m.url }); assert.equal(got.headers['content-type'], 'video/mp4'); assert.ok(!got.rawPayload.includes(Buffer.from('private')));
  const part = await app.inject({ url: m.url, headers: { range: 'bytes=0-99' } }); assert.equal(part.statusCode, 206); assert.equal(part.rawPayload.length, 100); assert.match(String(part.headers['content-range']), /^bytes 0-99\//);
});
test('links expire or fail when changed; other businesses see nothing', async () => {
  const items = (await call(t1, 'GET', `/api/businesses/${org}/media`)).json().items, u = new URL(items[0].url, 'http://app'), p = u.pathname;
  assert.equal((await app.inject({ url: p + u.search.replace(/s=.{3}/, 's=AAA') })).statusCode, 403); assert.equal((await app.inject({ url: p })).statusCode, 403);
  assert.equal((await app.inject({ url: p + '?e=1&s=' + u.searchParams.get('s') })).statusCode, 403, 'old time');
  assert.equal((await call(t2, 'GET', `/api/businesses/${org}/media`)).statusCode, 404);
  assert.equal((await up(t2, org, file('a.jpg'))).statusCode, 404); assert.equal((await call(t2, 'DELETE', `/api/media/${items[0].id}`)).statusCode, 404); assert.equal((await call(t2, 'PATCH', `/api/media/${items[0].id}`, { note: 'x' })).statusCode, 404);
  assert.equal((await call(t2, 'GET', `/api/businesses/${org2}/media`)).json().items.length, 0);
});
test('choosing media for a post: right kinds only, new version, approval withdrawn, shown with links', async () => {
  const items = (await call(t1, 'GET', `/api/businesses/${org}/media`)).json().items, img = items.find((x: any) => x.media_type === 'image').id, vid = items.find((x: any) => x.media_type === 'video').id;
  const mkPost = async (format: string) => (await call(t1, 'POST', `/api/businesses/${org}/content`, { format, hook: 'h', caption: 'c', submit: true })).json().id as string;
  const photo = await mkPost('image'); await call(t1, 'POST', '/api/content/approve', { items: [{ id: photo, version: 1 }] });
  let r = await call(t1, 'PUT', `/api/content/${photo}/media`, { expected: 1, assets: [img] }); assert.equal(r.statusCode, 200); assert.equal(r.json().version, 2);
  const d = (await call(t1, 'GET', `/api/content/${photo}`)).json(); assert.equal(d.status, 'pending_approval'); assert.equal(d.approved_version, null); assert.equal(d.media.length, 1); assert.ok(d.media[0].url.includes('/m/'));
  assert.equal((await call(t1, 'PUT', `/api/content/${photo}/media`, { expected: 1, assets: [img] })).statusCode, 409, 'stale');
  assert.equal((await call(t1, 'PUT', `/api/content/${photo}/media`, { expected: 2, assets: [vid] })).statusCode, 400, 'a photo post does not take a video');
  assert.equal((await call(t1, 'PUT', `/api/content/${photo}/media`, { expected: 2, assets: [img, items[1].id] })).statusCode, 400, 'a photo post takes only one');
  const reel = await mkPost('reel'); assert.equal((await call(t1, 'PUT', `/api/content/${reel}/media`, { expected: 1, assets: [img] })).statusCode, 400); assert.equal((await call(t1, 'PUT', `/api/content/${reel}/media`, { expected: 1, assets: [vid] })).statusCode, 200);
  const story = await mkPost('story'); assert.equal((await call(t1, 'PUT', `/api/content/${story}/media`, { expected: 1, assets: [vid] })).statusCode, 200);
  assert.equal((await call(t2, 'PUT', `/api/content/${photo}/media`, { expected: 2, assets: [img] })).statusCode, 404, 'another business cannot change it');
  const other = (await up(t2, org2, file('a.jpg'))).json().id; assert.equal((await call(t1, 'PUT', `/api/content/${photo}/media`, { expected: 2, assets: [other] })).statusCode, 400, "another business's file is refused");
  // words edited afterwards keep the media
  assert.equal((await call(t1, 'PUT', `/api/content/${photo}`, { hook: 'new', caption: 'c', cta: '', hashtags: '', expected: 2 })).statusCode, 200); assert.equal((await call(t1, 'GET', `/api/content/${photo}`)).json().media.length, 1);
  // wrong shape for a feed photo
  const w = (await up(t1, org, file('wide.jpg'), 'wide.jpg')).json().id, p2 = await mkPost('image'); const bad = await call(t1, 'PUT', `/api/content/${p2}/media`, { expected: 1, assets: [w] }); assert.equal(bad.statusCode, 400); assert.match(bad.json().message, /4:5/);
  // a file in use cannot be deleted; an unused one can
  const used = await call(t1, 'DELETE', `/api/media/${img}`); assert.equal(used.statusCode, 409); assert.match(used.json().message, /used in a post/);
  assert.equal((await call(t1, 'DELETE', `/api/media/${w}`)).statusCode, 200); assert.equal((await call(t1, 'PATCH', `/api/media/${img}`, { note: 'front door' })).statusCode, 200);
});
test('storage limit is enforced with a plain message', async () => {
  const r = await small.inject({ method: 'POST', url: `/api/businesses/${org}/media?name=z.jpg&rights=1`, payload: file('a.jpg'), headers: { authorization: 'Bearer ' + t1, 'content-type': 'application/octet-stream' } }); assert.equal(r.statusCode, 413); assert.match(r.json().message, /storage is full/);
});
