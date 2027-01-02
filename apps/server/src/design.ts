// Festival designs (NAT-2, NAT-4, NAT-5, D22): a real photo from Media is placed, unchanged, inside a festive frame drawn by our own code, with text drawn by our own code.
// No AI is used and nothing is charged to the AI allowance. The photo is only cropped to fit. Words are drawn from fonts we ship, so they are never misspelled.
import sharp from 'sharp';
import { fileURLToPath } from 'node:url';

const font = (n: string) => fileURLToPath(new URL('../fonts/' + n, import.meta.url));
export const FORMATS = { feed: [1080, 1350], story: [1080, 1920] } as const;
export type Format = keyof typeof FORMATS;
export const TEMPLATES = ['diwali'] as const;
export type Template = typeof TEMPLATES[number];
type Palette = { bg1: string; bg2: string; glow: string; gold: string; goldDark: string; head: string; sub: string };
export const PALETTES: Record<string, Palette> = {
  maroon: { bg1: '#3a0a14', bg2: '#7d1626', glow: '#ff9a2e', gold: '#f5d27a', goldDark: '#b98a2b', head: '#fbe6ae', sub: '#f3d9a0' },
  midnight: { bg1: '#0a1430', bg2: '#1f3270', glow: '#ffb347', gold: '#f5d27a', goldDark: '#b98a2b', head: '#fbe6ae', sub: '#dfe6ff' },
  cream: { bg1: '#fff7e6', bg2: '#f5dcab', glow: '#ffd27a', gold: '#b8862b', goldDark: '#8a5f14', head: '#6a1320', sub: '#7a3a2a' } };
export type Spec = { template: Template; palette: keyof typeof PALETTES & string; format: Format; headline: string; subline: string; name: string };

const esc = (s: string) => s.replace(/[<>&"']/g, c => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', '"': '&quot;', "'": '&#39;' }[c]!));
const clean = (s: string) => s.replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim();
const hindi = (s: string) => /[\u0900-\u097f]/.test(s);
/** Same small random numbers every time, so a design looks the same each time it is drawn. */
const rng = (seed: number) => () => { seed |= 0; seed = seed + 0x6d2b79f5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };

/** Where things go. Instagram covers the top and bottom of a Story with its own buttons, so Stories keep words well inside. */
const LAYOUT = {
  feed: { head: 118, photo: { x: 150, y: 290, w: 780, h: 730 }, sub: 1062, diya: 1196, name: 1258, rosette: 78 },
  story: { head: 300, photo: { x: 140, y: 590, w: 800, h: 800 }, sub: 1448, diya: 1565, name: 1668, rosette: 250 } } as const;

function diya(cx: number, y: number, s: number, p: Palette) {   // a small oil lamp: a bowl and a flame
  const w = 100 * s, h = 36 * s;
  return `<g>
    <circle cx="${cx}" cy="${y - 34 * s}" r="${46 * s}" fill="url(#flameGlow)"/>
    <path d="M${cx} ${y - 78 * s} C${cx + 20 * s} ${y - 52 * s} ${cx + 16 * s} ${y - 24 * s} ${cx} ${y - 16 * s} C${cx - 16 * s} ${y - 24 * s} ${cx - 20 * s} ${y - 52 * s} ${cx} ${y - 78 * s}Z" fill="url(#flame)"/>
    <path d="M${cx - w / 2} ${y - 14 * s} Q${cx} ${y + h * 1.25} ${cx + w / 2} ${y - 14 * s} Q${cx} ${y - 4 * s} ${cx - w / 2} ${y - 14 * s}Z" fill="${p.gold}" stroke="${p.goldDark}" stroke-width="${2 * s}"/>
    <ellipse cx="${cx}" cy="${y - 13 * s}" rx="${w / 2}" ry="${5 * s}" fill="${p.goldDark}"/></g>`;
}
function rosette(cx: number, cy: number, r: number, p: Palette) {   // eight petals and a centre
  const petals = Array.from({ length: 8 }, (_, i) => `<ellipse cx="${cx}" cy="${cy - r * 0.62}" rx="${r * 0.2}" ry="${r * 0.42}" transform="rotate(${i * 45} ${cx} ${cy})" fill="none" stroke="${p.gold}" stroke-width="3"/>`).join('');
  return `${petals}<circle cx="${cx}" cy="${cy}" r="${r * 0.16}" fill="${p.gold}"/><circle cx="${cx}" cy="${cy}" r="${r * 0.95}" fill="none" stroke="${p.goldDark}" stroke-width="2" stroke-dasharray="2 10"/>`;
}
function backdrop(spec: Spec) {
  const [W, H] = FORMATS[spec.format], p = PALETTES[spec.palette], L = LAYOUT[spec.format], r = rng(spec.format === 'feed' ? 7 : 11);
  const lights = Array.from({ length: 34 }, () => { const x = r() * W, y = r() * H, rad = 5 + r() * 16; return `<circle cx="${x.toFixed(0)}" cy="${y.toFixed(0)}" r="${rad.toFixed(0)}" fill="${p.glow}" opacity="${(0.08 + r() * 0.2).toFixed(2)}"/>`; }).join('');
  const corner = (x: number, y: number, sx: number, sy: number) => `<path d="M${x} ${y + sy * 70} V${y + sy * 24} Q${x} ${y} ${x + sx * 24} ${y} H${x + sx * 70}" fill="none" stroke="${p.gold}" stroke-width="5"/><circle cx="${x + sx * 14}" cy="${y + sy * 14}" r="6" fill="${p.gold}"/>`;
  const n = 5, gap = W / (n + 1), lamps = Array.from({ length: n }, (_, i) => diya(Math.round(gap * (i + 1)), L.diya + (i === 2 ? 0 : 6), i === 2 ? 1.25 : 1, p)).join('');
  return Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}"><defs>
    <linearGradient id="bg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${p.bg1}"/><stop offset="1" stop-color="${p.bg2}"/></linearGradient>
    <radialGradient id="halo" cx="0.5" cy="0.5" r="0.5"><stop offset="0" stop-color="${p.glow}" stop-opacity="0.55"/><stop offset="1" stop-color="${p.glow}" stop-opacity="0"/></radialGradient>
    <radialGradient id="flameGlow" cx="0.5" cy="0.5" r="0.5"><stop offset="0" stop-color="#ffd27a" stop-opacity="0.75"/><stop offset="1" stop-color="#ff9a2e" stop-opacity="0"/></radialGradient>
    <filter id="soft" x="-20%" y="-20%" width="140%" height="140%"><feGaussianBlur stdDeviation="16"/></filter>
    <linearGradient id="flame" x1="0" y1="1" x2="0" y2="0"><stop offset="0" stop-color="#ff7a1a"/><stop offset="0.6" stop-color="#ffb02e"/><stop offset="1" stop-color="#fff3b0"/></linearGradient></defs>
    <rect width="${W}" height="${H}" fill="url(#bg)"/>
    <ellipse cx="${W / 2}" cy="${L.photo.y + L.photo.h / 2}" rx="${W * 0.62}" ry="${L.photo.h * 0.78}" fill="url(#halo)"/>${lights}
    <rect x="${L.photo.x + 4}" y="${L.photo.y + 20}" width="${L.photo.w}" height="${L.photo.h}" rx="34" fill="#000" opacity="0.45" filter="url(#soft)"/>
    <rect x="34" y="34" width="${W - 68}" height="${H - 68}" rx="28" fill="none" stroke="${p.gold}" stroke-width="4"/>
    <rect x="54" y="54" width="${W - 108}" height="${H - 108}" rx="18" fill="none" stroke="${p.goldDark}" stroke-width="2"/>
    ${corner(54, 54, 1, 1)}${corner(W - 54, 54, -1, 1)}${corner(54, H - 54, 1, -1)}${corner(W - 54, H - 54, -1, -1)}
    ${rosette(W / 2, L.rosette, 44, p)}${lamps}</svg>`);
}
async function words(text: string, px: number, color: string, width: number, kind: 'head' | 'sub' | 'name') {
  const t = clean(text); if (!t) return null;
  const f = hindi(t) ? (kind === 'head' ? ['Noto Serif Devanagari Bold', 'NotoSerifDevanagari_700Bold.ttf'] : ['Noto Sans Devanagari', 'NotoSansDevanagari_400Regular.ttf'])
    : kind === 'head' ? ['Playfair Display Bold', 'PlayfairDisplay_700Bold.ttf'] : ['Playfair Display', 'PlayfairDisplay_400Regular.ttf'];
  const spaced = kind === 'name' && !hindi(t) ? `<span letter_spacing="3500">${esc(t.toUpperCase())}</span>` : esc(t);
  return sharp({ text: { text: `<span foreground="${color}">${spaced}</span>`, font: `${f[0]} ${px}`, fontfile: font(f[1]), rgba: true, width, align: 'center', wrap: 'word-char' } }).png().toBuffer();
}
const size = (t: string) => Math.max(46, Math.min(124, Math.floor(840 / (0.58 * Math.max(1, [...clean(t)].length)))));   // one line that fits the width

/** Draws the design. `photo` is the customer's own picture; it is only cropped to fit, never repainted. */
export async function renderDesign(spec: Spec, photo: Buffer, opts: { width?: number; quality?: number } = {}): Promise<Buffer> {
  const [W, H] = FORMATS[spec.format], p = PALETTES[spec.palette], L = LAYOUT[spec.format], ph = L.photo, R = 34;
  const frame = await sharp(photo).rotate().resize(ph.w, ph.h, { fit: 'cover', position: 'attention' })
    .composite([{ input: Buffer.from(`<svg width="${ph.w}" height="${ph.h}"><rect width="${ph.w}" height="${ph.h}" rx="${R}" fill="#fff"/></svg>`), blend: 'dest-in' }]).png().toBuffer();
  const border = Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}"><rect x="${ph.x - 7}" y="${ph.y - 7}" width="${ph.w + 14}" height="${ph.h + 14}" rx="${R + 7}" fill="none" stroke="${p.gold}" stroke-width="7"/>
    <rect x="${ph.x - 16}" y="${ph.y - 16}" width="${ph.w + 32}" height="${ph.h + 32}" rx="${R + 16}" fill="none" stroke="${p.goldDark}" stroke-width="2"/></svg>`);
  const layers: import("sharp").OverlayOptions[] = [{ input: frame, left: ph.x, top: ph.y }, { input: border, left: 0, top: 0 }];
  const at = async (text: string, px: number, color: string, y: number, kind: 'head' | 'sub' | 'name') => {
    const b = await words(text, px, color, W - 240, kind); if (!b) return; const m = await sharp(b).metadata();
    layers.push({ input: b, left: Math.max(0, Math.round((W - (m.width ?? 0)) / 2)), top: Math.round(y) }); };
  const hs = size(spec.headline); await at(spec.headline, hs, p.head, L.head + Math.round((124 - hs) * 0.3), 'head');
  await at(spec.subline, 46, p.sub, L.sub, 'sub'); await at(spec.name, 30, spec.palette === 'cream' ? p.head : p.gold, L.name, 'name');
  let img = sharp(await sharp(backdrop(spec)).png().toBuffer()).composite(layers);
  if (opts.width && opts.width < W) img = sharp(await img.png().toBuffer()).resize({ width: opts.width });
  return img.jpeg({ quality: opts.quality ?? 90, chromaSubsampling: '4:4:4' }).toBuffer();
}
export const cleanText = clean;

// ---- Routes ----
import type { FastifyInstance, FastifyRequest } from 'fastify';
import { z } from 'zod';
import type { Db } from './db.ts'; import { Problem } from './app.ts'; import { processUpload, saveLibraryAsset, storageCap } from './media.ts';

const body = z.object({
  template: z.enum(TEMPLATES).default('diwali'), palette: z.enum(Object.keys(PALETTES) as [string, ...string[]]).default('maroon'), format: z.enum(['feed', 'story']).default('feed'),
  headline: z.string().trim().min(1, 'Please choose the greeting.').max(40, 'Please keep the greeting to 40 letters or fewer.'), media_id: z.uuid() });   // the business name and tagline are never sent in: they are read from the business itself

export async function designRoutes(s: FastifyInstance, db: Db, env: Record<string, string | undefined>) {
  const user = <T>(r: FastifyRequest, fn: Parameters<typeof db.asUser<T>>[1]) => db.asUser<T>(r.session.userId, fn, false);
  const gone = () => new Problem(404, 'We could not find that, or you do not have access to it.'), id = z.object({ id: z.uuid() });
  // Reads the business and the chosen photo as the signed-in customer (row security), then fetches the file bytes.
  const load = async (r: FastifyRequest, org: string, b: z.infer<typeof body>) => {
    const [biz, asset] = await user(r, async q => [(await q('select name, tagline, status from organizations where id = $1', [org]))[0], (await q(`select id from media_assets where id = $1 and organization_id = $2 and media_type = 'image' and status = 'ready'`, [b.media_id, org]))[0]] as const);
    if (!biz) throw gone(); if (!asset) throw new Problem(400, 'Please choose a photo from your Media first.');
    const [blob] = await db.asService(x => x<{ data: Buffer }>('select data from private.media_blobs where asset_id = $1 and organization_id = $2', [b.media_id, org])); if (!blob) throw gone();
    return { biz, photo: blob.data };
  };
  const spec = (b: z.infer<typeof body>, biz: { name: string; tagline: string | null }): Spec => ({ template: b.template, palette: b.palette, format: b.format, headline: clean(b.headline), subline: clean(biz.tagline ?? ''), name: clean(biz.name) });

  // A small picture to look at while choosing. Nothing is saved and nothing is used from the AI allowance.
  s.post('/api/businesses/:id/designs/preview', { config: { rateLimit: { max: 40, timeWindow: '1 minute' } } }, async r => {
    const { id: o } = id.parse(r.params), b = body.parse(r.body), { biz, photo } = await load(r, o, b);
    const jpg = await renderDesign(spec(b, biz), photo, { width: 540, quality: 72 }); return { image: 'data:image/jpeg;base64,' + jpg.toString('base64') }; });

  // Saves the finished design in the business's Media, ready to attach to a post.
  s.post('/api/businesses/:id/designs', { config: { rateLimit: { max: 20, timeWindow: '1 minute' } } }, async r => {
    const { id: o } = id.parse(r.params), b = body.parse(r.body), { biz, photo } = await load(r, o, b);
    if (biz.status !== 'active') throw new Problem(403, 'This business is on hold, so files cannot be added right now.');
    const used = await user(r, async q => Number((await q('select coalesce(sum(bytes),0) b from media_assets where organization_id = $1', [o]))[0].b));
    const p = await processUpload(await renderDesign(spec(b, biz), photo)); if (used + p.data.length > storageCap(env)) throw new Problem(413, 'Your storage is full. Please delete files you no longer need.');
    return saveLibraryAsset(db, o, p, `${b.format === 'story' ? 'Story' : 'Post'} design: ${clean(b.headline)}`.slice(0, 120)); });
}
