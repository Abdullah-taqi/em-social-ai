// Photos and videos (MED-1, MED-3, MED-4, MED-6). Every file is checked by what it really is, rewritten clean (no location or camera
// details), and kept privately. Nobody gets a file without a short-lived signed link. Instagram gets one of these links to fetch a post's media.
import { createHash, createHmac, hkdfSync, timingSafeEqual, randomUUID } from 'node:crypto';
import { execFile } from 'node:child_process'; import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'; import { tmpdir } from 'node:os'; import { join } from 'node:path'; import { promisify } from 'node:util';
import type { FastifyInstance, FastifyRequest } from 'fastify';
import { z } from 'zod'; import sharp from 'sharp';
import { Problem } from './app.ts'; import type { Config } from './config.ts'; import type { Db } from './db.ts';

const run = promisify(execFile);
export const LIMITS = { image: 15 * 1024 * 1024, video: 60 * 1024 * 1024, videoSeconds: 90, minVideoSeconds: 3, pixels: 8000, storage: 500 * 1024 * 1024 };
const TYPES = ['image/jpeg', 'image/png', 'image/webp', 'video/mp4', 'video/quicktime', 'application/octet-stream'];

export type Processed = { media_type: 'image' | 'video'; mime: string; data: Buffer; width: number; height: number; duration_ms: number | null };
const bad = (m: string) => new Problem(400, m);

/** What the file really is, from its first bytes (not from its name or the type the browser claims). */
export function sniff(b: Buffer): 'jpeg' | 'png' | 'webp' | 'video' | 'heic' | null {
  if (b.length < 12) return null;
  if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return 'jpeg';
  if (b.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return 'png';
  if (b.subarray(0, 4).toString('latin1') === 'RIFF' && b.subarray(8, 12).toString('latin1') === 'WEBP') return 'webp';
  if (b.subarray(4, 8).toString('latin1') === 'ftyp') { const brand = b.subarray(8, 12).toString('latin1'); return /^(heic|heix|hevc|hevx|mif1|msf1|heim|heis)$/.test(brand) ? 'heic' : 'video'; }
  return null;
}
async function probe(file: string) {
  const { stdout } = await run('ffprobe', ['-v', 'error', '-print_format', 'json', '-show_format', '-show_streams', file], { timeout: 30_000, maxBuffer: 4_000_000 });
  return JSON.parse(stdout) as { format?: { duration?: string }; streams?: { codec_type: string; codec_name: string; width?: number; height?: number; pix_fmt?: string }[] };
}
export async function processUpload(input: Buffer): Promise<Processed> {
  const kind = sniff(input);
  if (!kind) throw bad('We could not read this file. Please use a JPEG, PNG or WebP photo, or an MP4 or MOV video.');
  if (kind === 'heic') throw bad('This is an iPhone HEIC photo, which we cannot use yet. On your iPhone, open Settings, Camera, Formats and choose Most Compatible, or share the photo as a JPEG.');
  const dir = await mkdtemp(join(tmpdir(), 'em-media-')), src = join(dir, 'in.bin');
  try {
    await writeFile(src, input);
    if (kind !== 'video') {
      if (input.length > LIMITS.image) throw bad('This photo is larger than 15 MB. Please choose a smaller one.');
      const p = await probe(src).catch(() => null), v = p?.streams?.find(s => s.codec_type === 'video');
      if (!v?.width || !v.height) throw bad('We could not read this photo. It may be damaged.');
      if (v.width > LIMITS.pixels || v.height > LIMITS.pixels) throw bad('This photo is too large in pixels. Please choose one under 8000 by 8000.');
      if (Math.min(v.width, v.height) < 320) throw bad('This photo is too small. Instagram needs at least 320 pixels on the short side.');
      const out = join(dir, 'out.jpg');   // one clean JPEG, no hidden camera or location details, at most 1440 wide
      await run('ffmpeg', ['-nostdin', '-v', 'error', '-i', src, '-frames:v', '1', '-vf', "scale='min(1440,iw)':-2", '-q:v', '3', '-map_metadata', '-1', '-y', out], { timeout: 60_000 }).catch(() => { throw bad('We could not prepare this photo. It may be damaged.'); });
      const data = await readFile(out), o = await probe(out).then(x => x.streams?.find(s => s.codec_type === 'video')).catch(() => undefined);
      return { media_type: 'image', mime: 'image/jpeg', data, width: o?.width ?? v.width, height: o?.height ?? v.height, duration_ms: null };
    }
    if (input.length > LIMITS.video) throw bad('This video is larger than 60 MB. Please choose a shorter or smaller one.');
    const p = await probe(src).catch(() => null), v = p?.streams?.find(s => s.codec_type === 'video'), au = p?.streams?.find(s => s.codec_type === 'audio'), secs = Number(p?.format?.duration);
    if (!v?.width || !v.height || !secs) throw bad('We could not read this video. It may be damaged.');
    if (v.codec_name !== 'h264' || (au && au.codec_name !== 'aac')) throw bad('This video format is not supported yet. Please use an MP4 or MOV video saved with H.264 video and AAC sound (the default on most phones when set to Most Compatible).');
    if (secs > LIMITS.videoSeconds) throw bad('This video is longer than 90 seconds. Please choose a shorter one.');
    if (secs < LIMITS.minVideoSeconds) throw bad('This video is shorter than 3 seconds. Instagram needs at least 3.');
    if (v.width > 4096 || v.height > 4096) throw bad('This video is too large in pixels. Please choose one up to 1080p.');
    const out = join(dir, 'out.mp4');   // same video, rewritten clean and ready to stream; nothing is re-encoded
    await run('ffmpeg', ['-nostdin', '-v', 'error', '-i', src, '-c', 'copy', '-map_metadata', '-1', '-movflags', '+faststart', '-f', 'mp4', '-y', out], { timeout: 120_000 }).catch(() => { throw bad('We could not prepare this video. It may be damaged.'); });
    return { media_type: 'video', mime: 'video/mp4', data: await readFile(out), width: v.width, height: v.height, duration_ms: Math.round(secs * 1000) };
  } finally { await rm(dir, { recursive: true, force: true }); }
}

// ---- Signed, short-lived links ----
export type LinkKey = Buffer | null;
export function linkKey(env: Record<string, string | undefined>, cfg: Config): LinkKey {
  const k = env.TOKEN_ENCRYPTION_KEY?.trim();
  if (k && k.length >= 32) return Buffer.from(hkdfSync('sha256', k, 'em-social-media-links', 'v1', 32));
  return cfg.production ? null : Buffer.from(hkdfSync('sha256', cfg.localSecret, 'em-social-media-links', 'v1', 32));
}
const sign = (key: Buffer, id: string, exp: number) => createHmac('sha256', key).update(`${id}.${exp}`).digest('base64url');
export const mediaLink = (key: LinkKey, appUrl: string, id: string, seconds: number, now = Date.now()) => { if (!key) return null; const e = Math.floor(now / 1000) + seconds; return `${appUrl}/m/${id}?e=${e}&s=${sign(key, id, e)}`; };
export function linkValid(key: LinkKey, id: string, e: string, s: string, now = Date.now()) {
  if (!key || !/^\d{1,12}$/.test(e) || Number(e) < now / 1000) return false;
  const want = Buffer.from(sign(key, id, Number(e))), got = Buffer.from(s); return want.length === got.length && timingSafeEqual(want, got);
}

export async function mediaPublicRoutes(app: FastifyInstance, cfg: Config, db: Db, env: Record<string, string | undefined>) {
  const key = linkKey(env, cfg);
  // Public: only with a valid signed link. Supports Range, which Instagram uses for video.
  app.get('/m/:id', { config: { rateLimit: { max: 120, timeWindow: '1 minute' } } }, async (r, reply) => {
    const { id } = z.object({ id: z.uuid() }).parse(r.params), q = z.object({ e: z.string(), s: z.string() }).safeParse(r.query);
    if (!q.success || !linkValid(key, id, q.data.e, q.data.s)) return reply.status(403).type('text/plain').send('This link has expired.');
    const [m] = await db.asService(x => x<{ data: Buffer; mime: string }>('select b.data, a.mime from private.media_blobs b join media_assets a on a.id = b.asset_id where b.asset_id = $1', [id]));
    if (!m) return reply.status(404).type('text/plain').send('Not found.');
    const total = m.data.length, range = /^bytes=(\d*)-(\d*)$/.exec(String(r.headers.range ?? ''));
    reply.header('content-type', m.mime).header('accept-ranges', 'bytes').header('cache-control', 'private, max-age=300').header('x-content-type-options', 'nosniff').header('cross-origin-resource-policy', 'cross-origin');
    if (range && (range[1] || range[2])) {
      const start = range[1] ? Number(range[1]) : Math.max(0, total - Number(range[2])), end = range[1] && range[2] ? Math.min(Number(range[2]), total - 1) : total - 1;
      if (start > end || start >= total) return reply.status(416).header('content-range', `bytes */${total}`).send();
      return reply.status(206).header('content-range', `bytes ${start}-${end}/${total}`).send(m.data.subarray(start, end + 1));
    }
    return reply.send(m.data);
  });
}

/** The most a business may keep in its library. */
export const storageCap = (env: Record<string, string | undefined>) => Number(env.MEDIA_LIMIT_MB) > 0 ? Number(env.MEDIA_LIMIT_MB) * 1024 * 1024 : LIMITS.storage;
/** Keeps one processed picture or video in a business's library. The same picture twice is kept once. */
export async function saveLibraryAsset(db: Db, org: string, p: Processed, name: string | null, design: Record<string, string> | null = null) {
  const sha = createHash('sha256').update(p.data).digest('hex');
  return db.asService(async x => {
    const [dup] = await x<{ id: string }>(`select id from media_assets where organization_id = $1 and sha256 = $2 and purpose = 'library'`, [org, sha]); if (dup) { if (design) await x(`update media_assets set design_meta = coalesce(design_meta, $2::jsonb) where id = $1`, [dup.id, JSON.stringify(design)]); return { id: dup.id, duplicate: true }; }
    const aid = randomUUID();
    await x(`insert into media_assets(id, organization_id, purpose, media_type, storage_key, mime, bytes, width, height, duration_ms, sha256, status, original_name, rights_confirmed, design_meta)
      values ($1, $2, 'library', $3, $4, $5, $6, $7, $8, $9, $10, 'ready', $11, true, $12::jsonb)`, [aid, org, p.media_type, `db/${org}/${aid}`, p.mime, p.data.length, p.width, p.height, p.duration_ms, sha, name, design ? JSON.stringify(design) : null]);
    await x('insert into private.media_blobs(asset_id, organization_id, data) values ($1, $2, $3)', [aid, org, p.data]);
    return { id: aid, duplicate: false }; });
}

export async function mediaRoutes(s: FastifyInstance, cfg: Config, db: Db, env: Record<string, string | undefined>) {
  const key = linkKey(env, cfg), user = <T>(r: FastifyRequest, fn: Parameters<typeof db.asUser<T>>[1]) => db.asUser<T>(r.session.userId, fn, r.method === 'GET');
  const gone = () => new Problem(404, 'We could not find that, or you do not have access to it.');
  const cap = storageCap(env);
  const link = (id: string, seconds = 900) => mediaLink(key, '', id, seconds);   // relative: works on whatever address the app is opened at
  // Signed-in area. Raw file bodies, one file per request.
  s.addContentTypeParser(TYPES, { parseAs: 'buffer' }, (_req, body, done) => done(null, body));
  s.get('/api/businesses/:id/media', async r => { const { id } = z.object({ id: z.uuid() }).parse(r.params), { designs } = z.object({ designs: z.enum(['0', '1']).default('0') }).parse(r.query);   // Photos shows only the customer's own files; finished designs are only listed when asked for (to attach to a post)
    return user(r, async q => {
      const rows = await q(`select a.id, a.media_type, a.bytes, a.width, a.height, a.duration_ms, a.user_note, a.original_name, a.created_at,
          (select count(*)::int from content_assets ca where ca.asset_id = a.id) as used,
          (select coalesce(sum(bytes),0) from media_assets t where t.organization_id = $1) as used_bytes from media_assets a where a.organization_id = $1 and a.purpose = 'library' and a.status = 'ready' ${designs === '1' ? '' : 'and a.design_meta is null'} order by a.created_at desc limit 500`, [id]);
      let used = rows.length ? Number(rows[0].used_bytes) : 0;
      if (!rows.length) { if (!(await q('select 1 from organizations where id = $1', [id])).length) throw gone(); used = Number((await q(`select coalesce(sum(bytes),0) b from media_assets where organization_id = $1`, [id]))[0].b); }
      return { items: rows.map(({ used_bytes: _u, ...x }) => ({ ...x, bytes: Number(x.bytes), url: link(x.id) })), used_bytes: used, limit_bytes: cap }; }); });
  s.post('/api/businesses/:id/media', { bodyLimit: LIMITS.video + 1024 * 1024, config: { rateLimit: { max: 60, timeWindow: '1 minute' } } }, async r => {
    const { id } = z.object({ id: z.uuid() }).parse(r.params), qs = z.object({ name: z.string().max(200).default(''), rights: z.string().optional() }).parse(r.query);
    if (qs.rights !== '1') throw new Problem(400, 'Please confirm that you own these files or have permission to use them, including from people shown.');
    if (!Buffer.isBuffer(r.body) || !r.body.length) throw bad('We did not receive a file. Please try again.');
    const [org, usage] = await user(r, async q => { const [o] = await q('select status from organizations where id = $1', [id]); if (!o) throw gone(); return [o, Number((await q('select coalesce(sum(bytes),0) b from media_assets where organization_id = $1', [id]))[0].b)] as const; });
    if (org.status !== 'active') throw new Problem(403, 'This business is on hold, so files cannot be added right now.');
    if (usage + r.body.length > cap) throw new Problem(413, 'Your storage is full. Please delete files you no longer need.');
    const p = await processUpload(r.body), name = qs.name.replace(/[\u0000-\u001f<>]/g, '').trim() || null;
    return saveLibraryAsset(db, id, p, name); });
  // The business logo (DSN-11): one per business, kept apart from the photo library, shown on designs only if the customer leaves it switched on.
  s.post('/api/businesses/:id/logo', { bodyLimit: 6 * 1024 * 1024, config: { rateLimit: { max: 20, timeWindow: '1 minute' } } }, async r => {
    const { id } = z.object({ id: z.uuid() }).parse(r.params), qs = z.object({ rights: z.string().optional() }).parse(r.query);
    if (qs.rights !== '1') throw bad('Please confirm that this logo is yours or that you have permission to use it.');
    if (!Buffer.isBuffer(r.body) || !r.body.length) throw bad('We did not receive a file. Please try again.');
    const kind = sniff(r.body); if (kind !== 'png' && kind !== 'jpeg' && kind !== 'webp') throw bad('Please use a PNG, JPEG or WebP picture for your logo.');
    const [o] = await user(r, q => q('select status from organizations where id = $1', [id])); if (!o) throw gone(); if (o.status !== 'active') throw new Problem(403, 'This business is on hold, so files cannot be added right now.');
    let png: Buffer, w = 0, h = 0; try { const out = await sharp(r.body, { limitInputPixels: 50e6 }).rotate().resize(600, 600, { fit: 'inside', withoutEnlargement: true }).png().toBuffer({ resolveWithObject: true }); png = out.data; w = out.info.width; h = out.info.height; } catch { throw bad('We could not read this picture. Please try another file.'); }
    await db.asService(async x => { await x(`delete from media_assets where organization_id = $1 and purpose = 'logo'`, [id]); const aid = randomUUID();
      await x(`insert into media_assets(id, organization_id, purpose, media_type, storage_key, mime, bytes, width, height, sha256, status, original_name, rights_confirmed) values ($1, $2, 'logo', 'image', $3, 'image/png', $4, $5, $6, $7, 'ready', 'Logo', true)`, [aid, id, `db/${id}/${aid}`, png.length, w, h, createHash('sha256').update(png).digest('hex')]);
      await x('insert into private.media_blobs(asset_id, organization_id, data) values ($1, $2, $3)', [aid, id, png]); });
    return { saved: true }; });
  s.get('/api/businesses/:id/logo', async r => { const { id } = z.object({ id: z.uuid() }).parse(r.params);
    const [o] = await user(r, q => q('select id from organizations where id = $1', [id])); if (!o) throw gone();
    const [b] = await db.asService(x => x<{ data: Buffer }>(`select m.data from private.media_blobs m join media_assets a on a.id = m.asset_id where a.organization_id = $1 and a.purpose = 'logo' limit 1`, [id]));
    return { image: b ? 'data:image/png;base64,' + (await sharp(b.data).resize(240, 240, { fit: 'inside' }).png().toBuffer()).toString('base64') : null }; });
  s.delete('/api/businesses/:id/logo', async r => { const { id } = z.object({ id: z.uuid() }).parse(r.params);
    const [o] = await user(r, q => q('select id from organizations where id = $1', [id])); if (!o) throw gone();
    await db.asService(x => x(`delete from media_assets where organization_id = $1 and purpose = 'logo'`, [id])); return { deleted: true }; });
  s.patch('/api/media/:id', async r => { const { id } = z.object({ id: z.uuid() }).parse(r.params), b = z.object({ note: z.string().trim().max(300) }).parse(r.body);
    await user(r, async q => { if (!(await q('select 1 from media_assets where id = $1', [id])).length) throw gone(); });
    await db.asService(x => x('update media_assets set user_note = $2 where id = $1', [id, b.note || null])); return { saved: true }; });
  s.delete('/api/media/:id', async r => { const { id } = z.object({ id: z.uuid() }).parse(r.params);
    await user(r, async q => { if (!(await q('select 1 from media_assets where id = $1', [id])).length) throw gone(); });
    try { await db.asService(x => x('delete from media_assets where id = $1', [id])); } catch (e: any) { if (['23503', '23001'].includes(e?.code)) throw new Problem(409, 'This file is used in a post. Remove it from the post first.'); throw e; }
    return { deleted: true }; });
}
