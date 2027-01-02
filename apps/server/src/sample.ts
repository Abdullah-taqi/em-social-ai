// A sample business (UX-17): a month of made-up activity, so the owner can see every screen filled in.
// Everything in it is clearly marked as sample, it has no real Instagram account, and the database refuses to publish it (migration 0021).
// It shows no results or numbers, because made-up results would look like real ones.
import type { FastifyInstance, FastifyRequest } from 'fastify';
import sharp from 'sharp'; import { z } from 'zod';
import type { Db } from './db.ts'; import { Problem } from './app.ts'; import { processUpload, saveLibraryAsset } from './media.ts';

const THEMES: [string, string, string][] = [['#8b5a2b', '#e9c98b', 'Sample brass lamp'], ['#2f4858', '#86bbd8', 'Sample gift box'], ['#7a3b1d', '#f2b880', 'Sample candle holder'], ['#3d5a45', '#b7d4a8', 'Sample planter'],
  ['#5b3a6b', '#d9b8e6', 'Sample wall art'], ['#8b3a3a', '#f0b3a0', 'Sample festival set'], ['#46586b', '#c6d3e0', 'Sample tray'], ['#6b5a2b', '#efdc96', 'Sample bowl']];
const photo = (i: number) => { const [a, b, label] = THEMES[i % THEMES.length];
  return sharp(Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="1200"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${a}"/><stop offset="1" stop-color="${b}"/></linearGradient></defs>
    <rect width="1200" height="1200" fill="url(#g)"/><circle cx="600" cy="560" r="${230 + (i % 3) * 30}" fill="#ffffff" fill-opacity="0.22"/><rect x="${430 + (i % 2) * 40}" y="${520}" width="340" height="300" rx="${40 + i * 6}" fill="#ffffff" fill-opacity="0.35"/>
    <text x="600" y="1060" font-family="sans-serif" font-size="56" font-weight="700" text-anchor="middle" fill="#ffffff">${label}</text><text x="600" y="1120" font-family="sans-serif" font-size="36" text-anchor="middle" fill="#ffffff" fill-opacity="0.85">Made-up picture</text></svg>`)).jpeg({ quality: 82 }).toBuffer(); };

type Item = { format: string; status: string; days: number; hour: number; hook: string; caption: string; cta: string; hashtags: string[]; photo?: number; feedback?: 'approved' | 'rejected'; reason?: string };
const PUB: Item[] = [
  { format: 'image', status: 'published', days: -29, hour: 18, hook: 'Made by hand, one piece at a time', caption: 'Every lamp starts as a plain sheet of brass and ends as something you will keep for years.', cta: 'Send us a message to order', hashtags: ['brass', 'handmade'], photo: 0, feedback: 'approved' },
  { format: 'story', status: 'published', days: -27, hour: 11, hook: 'Behind the scenes', caption: 'Polishing day at the workshop.', cta: '', hashtags: [], photo: 2 },
  { format: 'carousel', status: 'published', days: -25, hour: 18, hook: 'Five gift ideas for the wedding season', caption: 'Swipe to see five gifts that feel personal without being hard to choose.', cta: 'Ask us about gift boxes', hashtags: ['giftideas', 'wedding'], photo: 1, feedback: 'approved' },
  { format: 'image', status: 'published', days: -23, hour: 18, hook: 'Small things, big difference', caption: 'A brass candle holder on a shelf changes the whole corner.', cta: '', hashtags: ['homedecor'], photo: 2 },
  { format: 'reel', status: 'published', days: -21, hour: 19, hook: 'From sheet to shine', caption: 'Twenty seconds of the making of one bowl.', cta: 'Follow to see more', hashtags: ['process', 'craft'], photo: 7, feedback: 'approved' },
  { format: 'story', status: 'published', days: -20, hour: 10, hook: 'Good morning from the workshop', caption: '', cta: '', hashtags: [], photo: 6 },
  { format: 'image', status: 'published', days: -18, hour: 18, hook: 'Happy Dhanteras', caption: 'Wishing you a bright and prosperous start to the festive season.', cta: '', hashtags: ['dhanteras'], photo: 5, feedback: 'approved' },
  { format: 'image', status: 'published', days: -16, hour: 18, hook: 'Happy Diwali', caption: 'May your home glow with light, warmth and good company.', cta: '', hashtags: ['diwali'], photo: 5, feedback: 'approved' },
  { format: 'carousel', status: 'published', days: -13, hour: 18, hook: 'How to look after brass', caption: 'Three simple steps to keep your brass bright without harsh cleaners.', cta: 'Save this for later', hashtags: ['brasscare', 'tips'], photo: 7 },
  { format: 'reel', status: 'published', days: -11, hour: 19, hook: 'Packing your order', caption: 'How every gift box is packed before it leaves us.', cta: '', hashtags: ['packing'], photo: 1 },
  { format: 'image', status: 'published', days: -9, hour: 18, hook: 'Our planters are back', caption: 'Small brass planters, ready for a green corner.', cta: 'Message us to order', hashtags: ['planters'], photo: 3 },
  { format: 'story', status: 'published', days: -7, hour: 12, hook: 'Question of the day', caption: 'Which colour finish do you prefer?', cta: '', hashtags: [], photo: 4 },
  { format: 'image', status: 'published', days: -4, hour: 18, hook: 'Meet the maker', caption: 'Ravi has been shaping brass for twenty years. Every curve you see passed through his hands.', cta: '', hashtags: ['makers'], photo: 4 },
  { format: 'image', status: 'published', days: -2, hour: 18, hook: 'Gifts for the new year', caption: 'Start the year with something made to last.', cta: 'Message us for ideas', hashtags: ['newyear', 'gifts'], photo: 1, feedback: 'approved' }];
const NEXT: Item[] = [
  { format: 'image', status: 'scheduled', days: 1, hour: 18, hook: 'A new year, a new corner', caption: 'Brass decor that brings warmth to a room you use every day.', cta: '', hashtags: ['homedecor'], photo: 0 },
  { format: 'story', status: 'scheduled', days: 2, hour: 11, hook: 'Workshop moment', caption: '', cta: '', hashtags: [], photo: 2 },
  { format: 'reel', status: 'scheduled', days: 3, hour: 19, hook: 'Three ways to style a brass tray', caption: 'Quick ideas for the dining table, a desk and a bedside.', cta: 'Save for later', hashtags: ['styling'], photo: 6 },
  { format: 'image', status: 'scheduled', days: 5, hour: 18, hook: 'Makar Sankranti wishes', caption: 'Warm wishes for the harvest festival.', cta: '', hashtags: ['sankranti'], photo: 5 },
  { format: 'carousel', status: 'pending_approval', days: 6, hour: 18, hook: 'Choosing a corporate gift', caption: 'What to look for when you are gifting a team or a client.', cta: 'Ask us about bulk orders', hashtags: ['corporategifts'], photo: 1 },
  { format: 'image', status: 'pending_approval', days: 8, hour: 18, hook: 'Republic Day greetings', caption: 'Wishing everyone a proud Republic Day.', cta: '', hashtags: ['republicday'], photo: 3 },
  { format: 'story', status: 'pending_approval', days: 9, hour: 12, hook: 'Quick poll', caption: 'Lamps or candle holders?', cta: '', hashtags: [], photo: 0 },
  { format: 'image', status: 'needs_review', days: -1, hour: 18, hook: 'Weekend special', caption: 'This post missed its time. Choose a new time to keep it.', cta: '', hashtags: [], photo: 7 },
  { format: 'image', status: 'rejected', days: -6, hour: 18, hook: 'BUY NOW!!!', caption: 'Limited stock, hurry.', cta: '', hashtags: [], photo: 6, feedback: 'rejected', reason: 'unnatural' },
  { format: 'reel', status: 'rejected', days: -10, hour: 19, hook: 'Loud sale reel', caption: 'Everything must go.', cta: '', hashtags: [], photo: 2, feedback: 'rejected', reason: 'poor_caption' },
  { format: 'image', status: 'draft', days: 10, hour: 18, hook: 'Idea for later', caption: 'Write about the new planter range.', cta: '', hashtags: [], photo: 3 }];

export async function sampleRoutes(s: FastifyInstance, db: Db) {
  const user = <T>(r: FastifyRequest, fn: Parameters<typeof db.asUser<T>>[1]) => db.asUser<T>(r.session.userId, fn, false), id = z.object({ id: z.uuid() });
  const guard = async <T>(p: Promise<T>) => { try { return await p; } catch (e: any) { if (/forbidden/.test(e?.message)) throw new Problem(404, 'We could not find that, or you do not have access to it.'); if (/already/.test(e?.message)) throw new Problem(409, 'You already have a sample business.'); throw e; } };

  s.post('/api/sample', { config: { rateLimit: { max: 5, timeWindow: '1 minute' } } }, async r => {
    if (!(await db.asService(q => q(`select 1 from platform_admins where user_id = $1 and status = 'active'`, [r.session.userId]), true)).length) throw new Problem(404, 'We could not find that, or you do not have access to it.');   // Super Admin only (owner decision, 2 January 2027)
    const org: string = (await guard(user(r, async q => (await q('select public.create_sample_business($1) id', ['Asia/Kolkata']))[0].id)));
    try {
      const ids: string[] = []; for (let i = 0; i < THEMES.length; i++) ids.push((await saveLibraryAsset(db, org, await processUpload(await photo(i)), `${THEMES[i][2]}.jpg`)).id);
      const now = Date.now(), at = (d: number, h: number) => { const t = new Date(now + d * 864e5); t.setUTCHours(h - 5, 30, 0, 0); return t.toISOString(); };   // local clock hour in Asia/Kolkata
      const items = [...PUB, ...NEXT].map(x => ({ format: x.format, status: x.status, at: at(x.days, x.hour), hook: x.hook, caption: x.caption, cta: x.cta, hashtags: x.hashtags, asset: x.photo === undefined ? null : ids[x.photo], feedback: x.feedback ?? null, reason: x.reason ?? null }));
      await guard(user(r, q => q('select public.seed_sample_business($1, $2, $3)', [org, JSON.stringify({ description: 'We make handmade brass home decor and gifts. This is a made-up business so you can see how the app looks when it is in use.', tagline: 'Brass, made by hand', theme_colour: '#8b5a2b', tone: 'Warm, simple and proud of the craft', visual_style: 'Close-up product photos and behind the scenes' }), JSON.stringify(items)])));
      return { id: org };
    } catch (e) { await user(r, q => q('select public.delete_sample_business($1)', [org])).catch(() => {}); throw e; } });

  s.post('/api/businesses/:id/sample/delete', async r => { const { id: o } = id.parse(r.params); await guard(user(r, q => q('select public.delete_sample_business($1)', [o]))); return { ok: true }; });
}
