// Festival designs (NAT-2, NAT-4, NAT-5, D22, DSN-1 to DSN-6): a real photo from Media is placed, unchanged, inside a festive frame drawn by our own code, with words drawn by our own code.
// No AI is used and nothing is charged to the AI allowance. The photo is only cropped to fit. Greetings are fixed English, so they are never misspelled.
// The business name, tagline and theme colour are read from the business itself, so a design can never show another business's words or colours.
import sharp from 'sharp';
import { fileURLToPath } from 'node:url';
import { FESTIVALS, FESTIVAL_IDS, festival, type Look, type Palette } from './festivals.ts'; import { upcomingFestivals, todayIn } from './calendar.ts'; import { avoidLayouts, loadTaste, suggestLook, type Taste } from './taste.ts';

const font = (n: string) => fileURLToPath(new URL('../fonts/' + n, import.meta.url));
export const FORMATS = { feed: [1080, 1350], story: [1080, 1920], reel: [1080, 1920] } as const;
/** The rules for which size a design gets. Instagram needs 4:5 for posts and 9:16 for Stories and Reels; a carousel uses the post size. */
export const SIZE_FOR_POST = { image: 'feed', carousel: 'feed', story: 'story', reel: 'reel' } as const;
export const SIZE_INFO = { feed: { label: 'Post', size: '1080 × 1350 (4:5)' }, story: { label: 'Story', size: '1080 × 1920 (9:16)' }, reel: { label: 'Reel', size: '1080 × 1920 (9:16), 8 seconds, video' } } as const;
export type Format = keyof typeof FORMATS;
export const LOOKS = ['classic', 'night', 'light'] as const;
export type Spec = { festival: string; look: Look; format: Format; subline: string; name: string; brand: string | null; seed?: string; avoid?: readonly string[]; headline?: string; logo?: Buffer | null; contact?: string[]; show?: { name: boolean; tagline: boolean } };   // logo, contact lines and what to show come from the business's own settings (DSN-11)

const esc = (s: string) => s.replace(/[<>&"']/g, c => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', '"': '&quot;', "'": '&#39;' }[c]!));
export const cleanText = (s: string) => s.replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim();
/** Same small random numbers every time, so a design looks the same each time it is drawn. */
const rng = (seed: number) => () => { seed |= 0; seed = seed + 0x6d2b79f5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
const seedOf = (s: string) => [...s].reduce((a, c) => Math.imul(a ^ c.charCodeAt(0), 16777619) >>> 0, 2166136261);

// ---- The business's own theme colour ----
export const isHex = (s: unknown): s is string => typeof s === 'string' && /^#[0-9a-fA-F]{6}$/.test(s);
function toHsl(hex: string): [number, number, number] {
  const [r, g, b] = [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) / 255), mx = Math.max(r, g, b), mn = Math.min(r, g, b), l = (mx + mn) / 2, d = mx - mn;
  if (!d) return [0, 0, l]; const s = d / (1 - Math.abs(2 * l - 1)), h = mx === r ? ((g - b) / d + (g < b ? 6 : 0)) : mx === g ? (b - r) / d + 2 : (r - g) / d + 4; return [h * 60, s, l];
}
const fromHsl = (h: number, s: number, l: number) => { const a = s * Math.min(l, 1 - l), f = (n: number) => { const k = (n + h / 30) % 12; return Math.round(255 * (l - a * Math.max(-1, Math.min(k - 3, 9 - k, 1)))).toString(16).padStart(2, '0'); }; return `#${f(0)}${f(8)}${f(4)}`; };
/** The colours for one look. With a theme colour the background and words follow that colour; the festival's own gold and decorations stay. */
export function palette(festivalId: string, look: Look, brand: string | null): Palette {
  const base = festival(festivalId).looks[look]; if (!isHex(brand)) return base;
  const [h, s0] = toHsl(brand), s = Math.max(0.22, Math.min(0.85, s0));
  if (look === 'light') return { ...base, bg1: fromHsl(h, s * 0.5, 0.97), bg2: fromHsl(h, s * 0.6, 0.86), glow: fromHsl(h, s, 0.7), head: fromHsl(h, s, 0.2), sub: fromHsl(h, s * 0.8, 0.3) };
  return look === 'night' ? { ...base, bg1: fromHsl(h, s * 0.8, 0.07), bg2: fromHsl(h, s * 0.8, 0.18), glow: fromHsl(h, s, 0.55) } : { ...base, bg1: fromHsl(h, s, 0.14), bg2: fromHsl(h, s, 0.3), glow: fromHsl(h, s, 0.6) };
}

/** Four basic layouts. Each business gets its own order of them, worked out from its name and theme colour, and each festival takes the next one in that order.
 *  So two businesses' posts do not look alike, and one business's neighbouring festivals do not all look the same either (DSN-8). The same business always gets the same result. */
export const LAYOUT_NAMES = ['frame', 'arch', 'circle', 'full'] as const;
export type LayoutName = typeof LAYOUT_NAMES[number];
const ORDERS: LayoutName[][] = (function perm(a: LayoutName[]): LayoutName[][] { return a.length < 2 ? [a] : a.flatMap((x, i) => perm([...a.slice(0, i), ...a.slice(i + 1)]).map(r => [x, ...r])); })([...LAYOUT_NAMES]);   // all 24 orders
/** `avoid` lists layouts to skip (a layout the customer dislikes); the next one in the business's own order is used instead. */
export const layoutName = (seed: string, festivalId: string, avoid: readonly string[] = []): LayoutName => { const order = ORDERS[seedOf(seed || 'default') % ORDERS.length], i = Math.max(0, FESTIVAL_IDS.indexOf(festivalId as any)) % 4;
  for (let k = 0; k < 4; k++) { const l = order[(i + k) % 4]; if (!avoid.includes(l)) return l; } return order[i]; };
type Lay = { shape: 'round' | 'arch' | 'circle' | 'full'; head: number; photo: { x: number; y: number; w: number; h: number }; sub: number; row: number | null; name: number; top: number };
/** Where things go. Instagram covers the top and bottom of a Story with its own buttons, so Stories (and Reels) keep words well inside. */
const LAYOUTS: Record<'frame' | 'arch' | 'circle' | 'full', Record<'feed' | 'story', Lay>> = {
  frame: { feed: { shape: 'round', head: 118, photo: { x: 150, y: 290, w: 780, h: 700 }, sub: 1030, row: 1196, name: 1258, top: 78 }, story: { shape: 'round', head: 300, photo: { x: 140, y: 590, w: 800, h: 800 }, sub: 1440, row: 1580, name: 1668, top: 250 } },
  arch: { feed: { shape: 'arch', head: 1050, photo: { x: 190, y: 330, w: 700, h: 700 }, sub: 0, row: 250, name: 1262, top: 78 }, story: { shape: 'arch', head: 1420, photo: { x: 170, y: 560, w: 740, h: 800 }, sub: 0, row: 440, name: 1650, top: 250 } },
  circle: { feed: { shape: 'circle', head: 118, photo: { x: 190, y: 290, w: 700, h: 700 }, sub: 1030, row: 1196, name: 1258, top: 78 }, story: { shape: 'circle', head: 300, photo: { x: 190, y: 580, w: 700, h: 700 }, sub: 1330, row: 1520, name: 1650, top: 250 } },
  full: { feed: { shape: 'full', head: 1010, photo: { x: 0, y: 0, w: 1080, h: 1350 }, sub: 0, row: null, name: 1262, top: 78 }, story: { shape: 'full', head: 1380, photo: { x: 0, y: 0, w: 1080, h: 1920 }, sub: 0, row: null, name: 1650, top: 250 } } };
const layoutOf = (spec: Spec): Lay => LAYOUTS[layoutName(spec.seed ?? '', spec.festival, spec.avoid)][spec.format === 'feed' ? 'feed' : 'story'];
/** The outline of the photo, made `g` pixels bigger all round (used for the picture's mask, its gold borders and its shadow). */
function outline(l: Lay, g = 0): string {
  const { x: x0, y: y0, w: w0, h: h0 } = l.photo, x = x0 - g, y = y0 - g, w = w0 + 2 * g, h = h0 + 2 * g, r = 34 + g, t = w / 2;
  if (l.shape === 'circle') return `M${x} ${y + t} A${t} ${t} 0 1 1 ${x + w} ${y + t} A${t} ${t} 0 1 1 ${x} ${y + t} Z`;
  if (l.shape === 'arch') return `M${x} ${y + t} A${t} ${t} 0 0 1 ${x + w} ${y + t} V${y + h - r} A${r} ${r} 0 0 1 ${x + w - r} ${y + h} H${x + r} A${r} ${r} 0 0 1 ${x} ${y + h - r} Z`;
  return `M${x + r} ${y} H${x + w - r} A${r} ${r} 0 0 1 ${x + w} ${y + r} V${y + h - r} A${r} ${r} 0 0 1 ${x + w - r} ${y + h} H${x + r} A${r} ${r} 0 0 1 ${x} ${y + h - r} V${y + r} A${r} ${r} 0 0 1 ${x + r} ${y} Z`;
}

function backdrop(spec: Spec, p: Palette) {
  const [W, H] = FORMATS[spec.format], L = layoutOf(spec), fest = festival(spec.festival), r = rng(seedOf(spec.festival + spec.format)), full = L.shape === 'full';
  const corner = (x: number, y: number, sx: number, sy: number) => `<path d="M${x} ${y + sy * 70} V${y + sy * 24} Q${x} ${y} ${x + sx * 24} ${y} H${x + sx * 70}" fill="none" stroke="${p.gold}" stroke-width="5"/><circle cx="${x + sx * 14}" cy="${y + sy * 14}" r="6" fill="${p.gold}"/>`;
  const gap = W / 6, row = L.row === null ? '' : Array.from({ length: 5 }, (_, i) => fest.row(Math.round(gap * (i + 1)), L.row!, i === 2 ? 1.25 : 1, p, i)).join('');
  const frame = `<rect x="34" y="34" width="${W - 68}" height="${H - 68}" rx="28" fill="none" stroke="${p.gold}" stroke-width="4"/><rect x="54" y="54" width="${W - 108}" height="${H - 108}" rx="18" fill="none" stroke="${p.goldDark}" stroke-width="2"/>${corner(54, 54, 1, 1)}${corner(W - 54, 54, -1, 1)}${corner(54, H - 54, 1, -1)}${corner(W - 54, H - 54, -1, -1)}`;
  const defs = `<defs><linearGradient id="bg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${p.bg1}"/><stop offset="1" stop-color="${p.bg2}"/></linearGradient>
    <linearGradient id="fade" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${p.bg1}" stop-opacity="0"/><stop offset="0.55" stop-color="${p.bg1}" stop-opacity="0.9"/><stop offset="1" stop-color="${p.bg1}" stop-opacity="0.97"/></linearGradient>
    <radialGradient id="halo" cx="0.5" cy="0.5" r="0.5"><stop offset="0" stop-color="${p.glow}" stop-opacity="0.55"/><stop offset="1" stop-color="${p.glow}" stop-opacity="0"/></radialGradient>
    <radialGradient id="flameGlow" cx="0.5" cy="0.5" r="0.5"><stop offset="0" stop-color="#ffd27a" stop-opacity="0.75"/><stop offset="1" stop-color="#ff9a2e" stop-opacity="0"/></radialGradient>
    <filter id="soft" x="-20%" y="-20%" width="140%" height="140%"><feGaussianBlur stdDeviation="16"/></filter>
    <linearGradient id="flame" x1="0" y1="1" x2="0" y2="0"><stop offset="0" stop-color="#ff7a1a"/><stop offset="0.6" stop-color="#ffb02e"/><stop offset="1" stop-color="#fff3b0"/></linearGradient></defs>`;
  if (full) {   // the photo fills the whole picture; this layer goes on top of it
    const fy = L.head - 260;
    return Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">${defs}<rect y="${fy}" width="${W}" height="${H - fy}" fill="url(#fade)"/><rect width="${W}" height="${L.top + 150}" fill="${p.bg1}" opacity="0.35"/>${frame}${fest.top(W / 2, L.top, p)}</svg>`);
  }
  return Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">${defs}
    <rect width="${W}" height="${H}" fill="url(#bg)"/>
    <ellipse cx="${W / 2}" cy="${L.photo.y + L.photo.h / 2}" rx="${W * 0.62}" ry="${L.photo.h * 0.78}" fill="url(#halo)"/>${fest.scatter(W, H, r, p)}
    <path d="${outline(L, 0)}" transform="translate(4 20)" fill="#000" opacity="0.45" filter="url(#soft)"/>
    ${frame}${fest.top(W / 2, L.top, p)}${row}</svg>`);
}
async function words(text: string, px: number, color: string, width: number, kind: 'head' | 'sub' | 'name') {
  const t = cleanText(text); if (!t) return null;
  const spaced = kind === 'name' ? `<span letter_spacing="3500">${esc(t.toUpperCase())}</span>` : esc(t);
  return sharp({ text: { text: `<span foreground="${color}">${spaced}</span>`, font: `Playfair Display${kind === 'head' ? ' Bold' : ''} ${px}`, fontfile: font(kind === 'head' ? 'PlayfairDisplay_700Bold.ttf' : 'PlayfairDisplay_400Regular.ttf'), rgba: true, width, align: 'center', wrap: 'word-char' } }).png().toBuffer();
}
const size = (t: string) => Math.max(46, Math.min(124, Math.floor(840 / (0.58 * Math.max(1, [...cleanText(t)].length)))));   // one line that fits the width

/** Draws the design. `photo` is the customer's own picture; it is only cropped to fit, never repainted. */
export async function renderDesign(spec: Spec, photo: Buffer, opts: { width?: number; quality?: number } = {}): Promise<Buffer> {
  const [W, H] = FORMATS[spec.format], p = palette(spec.festival, spec.look, spec.brand), L = layoutOf(spec), ph = L.photo, full = L.shape === 'full', greeting = spec.headline !== undefined ? cleanText(spec.headline) : festival(spec.festival).greeting;
  let frame = sharp(photo).rotate().resize(ph.w, ph.h, { fit: 'cover', position: 'attention' });
  if (!full) frame = sharp(await frame.composite([{ input: Buffer.from(`<svg width="${ph.w}" height="${ph.h}"><path transform="translate(${-ph.x} ${-ph.y})" d="${outline(L, 0)}" fill="#fff"/></svg>`), blend: 'dest-in' }]).png().toBuffer());
  const border = Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}"><path d="${outline(L, 7)}" fill="none" stroke="${p.gold}" stroke-width="7"/><path d="${outline(L, 16)}" fill="none" stroke="${p.goldDark}" stroke-width="2"/></svg>`);
  const layers: import('sharp').OverlayOptions[] = full ? [] : [{ input: await frame.png().toBuffer(), left: ph.x, top: ph.y }, { input: border, left: 0, top: 0 }];
  const at = async (text: string, px: number, color: string, y: number, kind: 'head' | 'sub' | 'name', width = W - 240) => {
    const b = await words(text, px, color, width, kind); if (!b) return 0; const m = await sharp(b).metadata();
    layers.push({ input: b, left: Math.max(0, Math.round((W - (m.width ?? 0)) / 2)), top: Math.round(y) }); return m.height ?? 0; };
  const hs = Math.min(size(greeting || 'x'), L.shape === 'arch' ? 96 : 124), hy = L.head + Math.round((124 - hs) * 0.3), hh = greeting ? await at(greeting, hs, p.head, hy, 'head') : 0;
  if (spec.show?.tagline !== false) await at(spec.subline, 46, p.sub, L.sub || hy + hh + 20, 'sub');
  // The footer has fixed places (DSN-11): name, then one line of contact details, centred and kept clear of the logo badge on the right.
  let fy = L.name; if (spec.show?.name !== false && cleanText(spec.name)) { await at(spec.name, 30, spec.look === 'light' ? p.head : p.gold, fy, 'name'); fy += 42; }
  const contact = (spec.contact ?? []).map(cleanText).filter(Boolean).join('   ·   ');
  if (contact) { const cb = await words(contact, Math.max(15, Math.min(22, Math.floor(740 / (0.5 * [...contact].length)))), spec.look === 'light' ? p.head : p.sub, W - 340, 'sub');
    if (cb) { const m = await sharp(cb).metadata(), cw = m.width ?? 0, ch = m.height ?? 0, left = Math.max(0, Math.round((W - cw) / 2));
      if (fy + ch > H - 80) layers.push({ input: Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${cw + 36}" height="${ch + 6}"><rect width="${cw + 36}" height="${ch + 6}" rx="8" fill="${full ? p.bg1 : p.bg2}"/></svg>`), left: left - 18, top: Math.round(fy) - 3 });   // near the bottom border, the words sit on a small patch so the frame line does not cut through them
      layers.push({ input: cb, left, top: Math.round(fy) }); } }
  if (spec.logo) { const badge = await sharp(Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="96" height="96"><rect width="96" height="96" rx="20" fill="#ffffff" fill-opacity="0.95"/></svg>')).composite([{ input: await sharp(spec.logo).resize(76, 76, { fit: 'inside' }).png().toBuffer(), gravity: 'center' }]).png().toBuffer(); layers.push({ input: badge, left: W - 140, top: L.name - 14 }); }
  const base = full ? await frame.png().toBuffer() : await sharp(backdrop(spec, p)).png().toBuffer();
  if (full) layers.unshift({ input: backdrop(spec, p), left: 0, top: 0 });
  let img = sharp(base).composite(layers);
  if (opts.width && opts.width < W) img = sharp(await img.png().toBuffer()).resize({ width: opts.width });
  return img.jpeg({ quality: opts.quality ?? 90, chromaSubsampling: '4:4:4' }).toBuffer();
}

/** A Reel must be a video. The finished design moves very slowly (a gentle zoom) for 8 seconds, with no sound. */
export async function renderReel(spec: Spec, photo: Buffer): Promise<Buffer> {
  const { mkdtemp, writeFile, readFile, rm } = await import('node:fs/promises'), { tmpdir } = await import('node:os'), { join } = await import('node:path'), { execFile } = await import('node:child_process'), { promisify } = await import('node:util');
  const dir = await mkdtemp(join(tmpdir(), 'reel-')); try {
    const still = join(dir, 'still.jpg'), out = join(dir, 'reel.mp4'); await writeFile(still, await renderDesign(spec, photo));
    const frames = 8 * 30, zoom = `zoompan=z='1+0.06*on/${frames}':x='iw/2-(iw/zoom/2)':y='ih/2-(ih/zoom/2)':d=${frames}:s=1080x1920:fps=30`;
    await promisify(execFile)('ffmpeg', ['-nostdin', '-v', 'error', '-loop', '1', '-i', still, '-vf', `scale=2160:3840,${zoom},format=yuv420p`, '-t', '8', '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '23', '-movflags', '+faststart', '-an', '-map_metadata', '-1', '-y', out], { timeout: 120_000 });
    return await readFile(out);
  } finally { await rm(dir, { recursive: true, force: true }); }
}

// ---- Routes ----
import type { FastifyInstance, FastifyRequest } from 'fastify';
import { z } from 'zod';
import type { Db } from './db.ts'; import { Problem } from './app.ts'; import { processUpload, saveLibraryAsset, storageCap } from './media.ts';

const body = z.object({ headline: z.string().max(30, 'Please keep the headline to 30 letters or fewer.').optional(), colour: z.number().int().min(0).max(4).default(0), festival: z.enum([...FESTIVAL_IDS, 'custom']).default('diwali'), look: z.enum(LOOKS).default('classic'), format: z.enum(['feed', 'story', 'reel']).default('feed'), media_id: z.uuid() });   // the greeting, business name, tagline and colour are never sent in: they come from the festival and the business

type Biz = { name: string; tagline: string | null; theme_colour: string | null; theme_colours: string[]; website: string | null; contact_phone: string | null; contact_email: string | null; design_show: Record<string, boolean>; status: string; timezone: string };
export async function designRoutes(s: FastifyInstance, db: Db, env: Record<string, string | undefined>) {
  const user = <T>(r: FastifyRequest, fn: Parameters<typeof db.asUser<T>>[1]) => db.asUser<T>(r.session.userId, fn, false);
  const gone = () => new Problem(404, 'We could not find that, or you do not have access to it.'), id = z.object({ id: z.uuid() });
  const orgRow = async (r: FastifyRequest, org: string) => { const [b] = await user(r, q => q('select name, tagline, theme_colour, theme_colours, website, contact_phone, contact_email, design_show, status, timezone from organizations where id = $1', [org])); if (!b) throw gone(); return b as Biz; };
  // Reads the business and the chosen photo as the signed-in customer (row security), then fetches the file bytes.
  const load = async (r: FastifyRequest, org: string, b: z.infer<typeof body>) => {
    const biz = await orgRow(r, org), [asset] = await user(r, q => q(`select id from media_assets where id = $1 and organization_id = $2 and media_type = 'image' and status = 'ready'`, [b.media_id, org]));
    if (!asset) throw new Problem(400, 'Please choose a photo from your Media first.');
    const [blob] = await db.asService(x => x<{ data: Buffer }>('select data from private.media_blobs where asset_id = $1 and organization_id = $2', [b.media_id, org])); if (!blob) throw gone();
    const [lg] = await db.asService(x => x<{ data: Buffer }>(`select m.data from private.media_blobs m join media_assets a on a.id = m.asset_id where a.organization_id = $1 and a.purpose = 'logo' limit 1`, [org]));
    return { biz, photo: blob.data, logo: lg?.data ?? null, taste: await user(r, q => loadTaste(q, org)) };
  };
  const on = (biz: Biz, k: string) => biz.design_show?.[k] !== false;
  const spec = (b: z.infer<typeof body>, biz: Biz, taste: Taste, logo: Buffer | null = null): Spec => { const main = biz.theme_colours?.[0] ?? biz.theme_colour, brand = biz.theme_colours?.[b.colour] ?? main;
    return { headline: b.festival === 'custom' ? cleanText(b.headline ?? '') : undefined, avoid: avoidLayouts(taste), festival: b.festival, look: b.look, format: b.format, subline: cleanText(biz.tagline ?? ''), name: cleanText(biz.name), brand: isHex(brand) ? brand : null, seed: `${biz.name}|${main ?? ''}`,
      show: { name: on(biz, 'name'), tagline: on(biz, 'tagline') }, logo: on(biz, 'logo') ? logo : null,
      contact: [on(biz, 'phone') && biz.contact_phone, on(biz, 'email') && biz.contact_email, on(biz, 'website') && biz.website?.replace(/^https?:\/\//, '').replace(/\/$/, '')].filter((x): x is string => !!x) }; };

  // What the design screen shows: the festivals, the three colour looks in this business's own colour, and the words that will be added.
  s.get('/api/businesses/:id/designs/options', async r => { const { id: o } = id.parse(r.params), biz = await orgRow(r, o), brand = isHex(biz.theme_colour) ? biz.theme_colour : null, taste = await user(r, q => loadTaste(q, o)), avoid = avoidLayouts(taste), seed = `${biz.name}|${biz.theme_colour ?? ''}`;
    // The look to start on is the one this business likes best (LRN-2). Looks it has said to avoid are marked.
    const colours = biz.theme_colours?.length ? biz.theme_colours : brand ? [brand] : [], hasLogo = !!(await user(r, q => q(`select 1 from media_assets where organization_id = $1 and purpose = 'logo' limit 1`, [o]))).length;
    return { colours, looks_by_colour: colours.map(c => Object.fromEntries(LOOKS.map(l => [l, palette('diwali', l, c).bg2]))), details: { logo: hasLogo && on(biz, 'logo'), name: on(biz, 'name'), tagline: on(biz, 'tagline') && !!biz.tagline, phone: on(biz, 'phone') && !!biz.contact_phone, email: on(biz, 'email') && !!biz.contact_email, website: on(biz, 'website') && !!biz.website },
      name: biz.name, tagline: biz.tagline, theme_colour: brand, sizes: SIZE_INFO, size_for_post: SIZE_FOR_POST, suggested_look: suggestLook(taste), avoid_looks: LOOKS.filter(l => taste.rows.some(x => x.trait === 'look:' + l && x.rule === 'avoid')), liked_looks: LOOKS.filter(l => taste.rows.some(x => x.trait === 'look:' + l && x.likes > x.dislikes)),
      festivals: FESTIVALS.map(f => ({ id: f.id, label: f.label, greeting: f.greeting, layout: layoutName(seed, f.id, avoid), swatch: palette(f.id, 'classic', brand).bg2 })), looks: Object.fromEntries(LOOKS.map(l => [l, palette('diwali', l, brand).bg2])) }; });

  // Festivals coming up, counted from today's real date in the business's own time zone, in any year (FCL-1). Nothing is posted or made by itself.
  s.get('/api/businesses/:id/festivals/upcoming', async r => { const { id: o } = id.parse(r.params), q = z.object({ days: z.coerce.number().int().min(1).max(400).default(60) }).parse(r.query), biz = await orgRow(r, o), brand = isHex(biz.theme_colour) ? biz.theme_colour : null, today = todayIn(biz.timezone), seed = `${biz.name}|${biz.theme_colour ?? ''}`, avoid = avoidLayouts(await user(r, q => loadTaste(q, o)));
    return { today, days: q.days, items: upcomingFestivals(today, q.days).map(f => ({ ...f, label: festival(f.id).label, greeting: festival(f.id).greeting, layout: layoutName(seed, f.id, avoid), swatch: palette(f.id, 'classic', brand).bg2 })) }; });

  // A small picture to look at while choosing. Nothing is saved and nothing is used from the AI allowance.
  s.post('/api/businesses/:id/designs/preview', { config: { rateLimit: { max: 40, timeWindow: '1 minute' } } }, async r => {
    const { id: o } = id.parse(r.params), b = body.parse(r.body), { biz, photo, logo, taste } = await load(r, o, b);
    const jpg = await renderDesign({ ...spec(b, biz, taste, logo), format: b.format === 'feed' ? 'feed' : 'story' }, photo, { width: 540, quality: 72 }); return { image: 'data:image/jpeg;base64,' + jpg.toString('base64') }; });

  // Saves the finished design in the business's Media, ready to attach to a post.
  s.post('/api/businesses/:id/designs', { config: { rateLimit: { max: 20, timeWindow: '1 minute' } } }, async r => {
    const { id: o } = id.parse(r.params), b = body.parse(r.body), { biz, photo, logo, taste } = await load(r, o, b);
    if (biz.status !== 'active') throw new Problem(403, 'This business is on hold, so files cannot be added right now.');
    const used = await user(r, async q => Number((await q('select coalesce(sum(bytes),0) b from media_assets where organization_id = $1', [o]))[0].b));
    const p = await processUpload(b.format === 'reel' ? await renderReel(spec(b, biz, taste, logo), photo) : await renderDesign(spec(b, biz, taste, logo), photo)); if (used + p.data.length > storageCap(env)) throw new Problem(413, 'Your storage is full. Please delete files you no longer need.');
    const sp = spec(b, biz, taste, logo);
    return saveLibraryAsset(db, o, p, `${SIZE_INFO[b.format].label} design: ${b.festival === 'custom' ? cleanText(b.headline ?? '') || 'your own post' : festival(b.festival).greeting}`.slice(0, 120), { festival: b.festival, look: b.look, layout: layoutName(sp.seed ?? '', b.festival, sp.avoid), format: b.format }); });
}
