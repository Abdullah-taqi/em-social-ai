// Posts and the approval flow. Every change goes through a database function that checks access, versions and status.
// Times: the browser sends the business's own local time ("2027-01-05T10:30"); the server turns it into UTC using the business time zone (CAL-3).
import type { FastifyInstance, FastifyRequest } from 'fastify';
import { z } from 'zod';
import type { Db } from './db.ts';
import { Problem } from './app.ts'; import type { Config } from './config.ts'; import { linkKey, mediaLink } from './media.ts'; import { instagramReady } from './instagram.ts';

export const REASONS = ['design_style', 'unnatural', 'wrong_product', 'poor_caption', 'wrong_audience', 'incorrect_information', 'repetitive', 'wrong_time', 'other'] as const;
const uid = z.uuid(), when = z.string().regex(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/, 'Please choose a date and time.');
const words = z.object({
  hook: z.string().trim().max(200).default(''), caption: z.string().trim().max(2200).default(''), cta: z.string().trim().max(200).default(''),
  hashtags: z.string().max(1000).default('').transform(s => [...new Set(s.split(/[\s,]+/).map(h => h.replace(/^#+/, '')).filter(Boolean))]),   // "#a, b" -> ["a","b"]
});
const hasText = (b: { hook: string; caption: string }) => b.hook.length + b.caption.length > 0;
const create = words.extend({ format: z.enum(['image', 'carousel', 'reel', 'story']), when: when.nullable().default(null), submit: z.boolean().default(false) });
const edit = words.extend({ expected: z.number().int().positive() });
const LOCAL = (p: string, org: string) => `((${p})::timestamp at time zone (select timezone from organizations where id = ${org}))`;
const SELECT = `select c.id, c.organization_id, c.format, c.status, c.scheduled_at, c.current_version, c.approved_version, c.attention_reason, c.social_account_id, c.published_at,
    v.hook, v.caption, v.cta, v.hashtags, o.timezone from content_items c
  join content_versions v on v.content_item_id = c.id and v.version = c.current_version join organizations o on o.id = c.organization_id`;

export async function contentRoutes(s: FastifyInstance, db: Db, cfg: Config, env: Record<string, string | undefined>, afterPostNow?: () => void) {
  const key = linkKey(env, cfg);
  const user = <T>(r: FastifyRequest, fn: Parameters<typeof db.asUser<T>>[1]) => db.asUser<T>(r.session.userId, fn, r.method === 'GET');
  const gone = () => new Problem(404, 'We could not find that, or you do not have access to it.');

  s.get('/api/businesses/:id/content', async r => { const { id } = z.object({ id: uid }).parse(r.params), { filter } = z.object({ filter: z.enum(['waiting', 'all']).default('waiting') }).parse(r.query);
    return user(r, async q => { const rows = await q(`${SELECT} where c.organization_id = $1 ${filter === 'waiting' ? `and c.status = 'pending_approval'` : ''} order by coalesce(c.scheduled_at, c.created_at), c.created_at limit 200`, [id]);
      if (!rows.length && !(await q('select 1 from organizations where id = $1', [id])).length) throw gone();
      const pics = rows.length ? await q(`select distinct on (ca.content_item_id) ca.content_item_id cid, m.id, m.media_type from content_assets ca join media_assets m on m.id = ca.asset_id join content_items c on c.id = ca.content_item_id and ca.version = c.current_version where c.organization_id = $1 and ca.role = 'source' and m.media_type = 'image' order by ca.content_item_id, ca.position`, [id]) : [],   // first picture of each post, for the list
        by = new Map(pics.map(p => [p.cid, { id: p.id, media_type: p.media_type, url: mediaLink(key, '', p.id, 900) }]));
      return rows.map(r => ({ ...r, thumb: by.get(r.id) ?? null })); }); });   // the existence check only runs when nothing came back
  // Week or month grid: first day (business-local) and number of days
  s.get('/api/businesses/:id/calendar', async r => { const { id } = z.object({ id: uid }).parse(r.params), p = z.object({ start: z.string().regex(/^\d{4}-\d{2}-\d{2}$/), days: z.coerce.number().int().min(1).max(42) }).parse(r.query);
    return user(r, async q => { const rows = await q(`${SELECT} where c.organization_id = $1 and c.status <> 'rejected' and c.scheduled_at >= ${LOCAL('$2::date', '$1')} and c.scheduled_at < ${LOCAL(`$2::date + $3::int`, '$1')} order by c.scheduled_at`, [id, p.start, p.days]);
      if (!rows.length && !(await q('select 1 from organizations where id = $1', [id])).length) throw gone(); return rows; }); });
  s.post('/api/businesses/:id/content', async r => { const { id } = z.object({ id: uid }).parse(r.params), b = create.parse(r.body);
    if (!hasText(b)) throw new Problem(400, 'Please write something for the post first.');
    return user(r, async q => (await q(`select create_draft($1, $2, $3, $4, $5, $6, ${b.when ? LOCAL('$7::text', '$1') : '$7::timestamptz'}, $8) id`, [id, b.format, b.hook, b.caption, b.cta, b.hashtags, b.when, b.submit]))[0]); });
  s.get('/api/content/:id', async r => { const { id } = z.object({ id: uid }).parse(r.params);
    return user(r, async q => { const [c] = await q(`${SELECT} where c.id = $1`, [id]); if (!c) throw gone();
      const history = await q(`select action, reason, note, created_at from content_feedback where content_item_id = $1 order by created_at desc limit 20`, [id]),
        media = (await q(`select m.id, m.media_type, m.width, m.height from content_assets ca join media_assets m on m.id = ca.asset_id where ca.content_item_id = $1 and ca.version = $2 and ca.role = 'source' order by ca.position`, [id, c.current_version]))
          .map(m => ({ ...m, url: mediaLink(key, '', m.id, 900) })),
        accounts = await q(`select a.id, a.username from social_accounts a join social_connections k on k.id = a.connection_id where a.organization_id = $1 and a.status = 'connected' and k.status = 'active' order by a.username`, [c.organization_id]);
      return { ...c, history, media, accounts }; }); });
  // The one button that sends a real post (IG-7). Needs the exact words "POST", an approved version that is still current, and media.
  s.post('/api/content/:id/post-now', { config: { rateLimit: { max: 10, timeWindow: '1 minute' } } }, async r => { const { id } = z.object({ id: uid }).parse(r.params),
      b = z.object({ expected: z.number().int().positive(), account: uid.optional(), confirm: z.literal('POST') }).parse(r.body);
    if (!instagramReady(env)) throw new Problem(503, 'Posting to Instagram is not switched on yet. Please try again later.');
    const out = await user(r, async q => { const [c] = await q('select organization_id, format from content_items where id = $1', [id]); if (!c) throw gone();
      const accts = await q(`select a.id from social_accounts a join social_connections k on k.id = a.connection_id where a.organization_id = $1 and a.status = 'connected' and k.status = 'active'`, [c.organization_id]);
      const account = b.account ?? (accts.length === 1 ? accts[0].id : null); if (!account) throw new Problem(400, accts.length ? 'Please choose which Instagram account to post to.' : 'Connect an Instagram account in Settings first.');
      const [m] = await q(`select count(*)::int n from content_assets ca join media_assets a on a.id = ca.asset_id and a.status = 'ready' where ca.content_item_id = $1 and ca.version = $2 and ca.role = 'source'`, [id, b.expected]);
      if (m.n < (c.format === 'carousel' ? 2 : 1)) throw new Problem(400, c.format === 'carousel' ? 'A carousel needs at least two photos. Please add them first.' : 'This post has no picture or video yet. Please add one first.');
      return (await q('select post_now($1, $2, $3) status', [id, b.expected, account]))[0]; });
    afterPostNow?.(); return out; });
  // Schedules one approved post on one account at a chosen time (IG-7). The worker then posts it by itself at that time.
  s.post('/api/content/:id/schedule', { config: { rateLimit: { max: 20, timeWindow: '1 minute' } } }, async r => { const { id } = z.object({ id: uid }).parse(r.params),
      b = z.object({ expected: z.number().int().positive(), account: uid.optional(), when: when.nullable().default(null), confirm: z.literal('SCHEDULE') }).parse(r.body);
    if (!instagramReady(env)) throw new Problem(503, 'Posting to Instagram is not switched on yet. Please try again later.');
    const out = await user(r, async q => { const [c] = await q('select organization_id, format, scheduled_at, timezone from content_items join organizations o on o.id = organization_id where content_items.id = $1', [id]); if (!c) throw gone();
      const accts = await q(`select a.id from social_accounts a join social_connections k on k.id = a.connection_id where a.organization_id = $1 and a.status = 'connected' and k.status = 'active'`, [c.organization_id]);
      const account = b.account ?? (accts.length === 1 ? accts[0].id : null); if (!account) throw new Problem(400, accts.length ? 'Please choose which Instagram account to post to.' : 'Connect an Instagram account in Settings first.');
      if (!b.when && !c.scheduled_at) throw new Problem(400, 'Please choose a date and time.');
      const [m] = await q(`select count(*)::int n from content_assets ca join media_assets a on a.id = ca.asset_id and a.status = 'ready' where ca.content_item_id = $1 and ca.version = $2 and ca.role = 'source'`, [id, b.expected]);
      if (m.n < (c.format === 'carousel' ? 2 : 1)) throw new Problem(400, c.format === 'carousel' ? 'A carousel needs at least two photos. Please add them first.' : 'This post has no picture or video yet. Please add one first.');
      return (await q(`select schedule_post($1, $2, $3, ${b.when ? LOCAL('$4::text', '$5::uuid') : '$4::timestamptz'}) status`, [id, b.expected, account, b.when ?? c.scheduled_at, ...(b.when ? [c.organization_id] : [])]))[0]; });
    afterPostNow?.(); return out; });
  // Takes a scheduled post back before it starts going out.
  s.post('/api/content/:id/unschedule', async r => { const { id } = z.object({ id: uid }).parse(r.params);
    return user(r, async q => { const [c] = await q('select 1 from content_items where id = $1', [id]); if (!c) throw gone(); return (await q('select unschedule_post($1) status', [id]))[0]; }); });
  // Choose the pictures or videos for a post. Changing them is a change to the post: new version, approval withdrawn.
  s.put('/api/content/:id/media', async r => { const { id } = z.object({ id: uid }).parse(r.params), b = z.object({ expected: z.number().int().positive(), assets: z.array(uid).max(10) }).parse(r.body);
    return user(r, async q => { const [c] = await q('select format from content_items where id = $1', [id]); if (!c) throw gone();
      const rows = await q('select id, media_type, width, height from media_assets where id = any($1::uuid[])', [b.assets]);
      for (const m of rows) { const ratio = m.width / m.height;   // Instagram refuses feed photos outside 4:5 to 1.91:1, and stories/reels wider than 1.91:1
        if (c.format === 'story' ? ratio > 1.91 : c.format === 'reel' ? ratio > 1.91 : (m.media_type === 'image' && (ratio < 0.8 || ratio > 1.91)))
          throw new Problem(400, c.format === 'image' || c.format === 'carousel' ? 'Instagram feed photos must be between tall (4:5) and wide (1.91 to 1). Please choose another photo, or crop this one before adding it.' : 'This shape is too wide for Instagram. Please choose a tall or square one.'); }
      return (await q('select set_content_media($1, $2, $3::uuid[]) version', [id, b.expected, b.assets]))[0]; }); });
  s.put('/api/content/:id', async r => { const { id } = z.object({ id: uid }).parse(r.params), b = edit.parse(r.body);
    if (!hasText(b)) throw new Problem(400, 'Please write something for the post first.');
    return user(r, async q => (await q('select save_content_version($1, $2, $3, $4, $5, $6, null) version', [id, b.expected, b.hook, b.caption, b.cta, b.hashtags]))[0]); });
  // Approves exactly the version each person was shown. A post that changed meanwhile is skipped and counted.
  s.post('/api/content/approve', async r => { const { items } = z.object({ items: z.array(z.object({ id: uid, version: z.number().int().positive() })).min(1).max(50) }).parse(r.body);
    return user(r, async q => { const rows = await q('select approve_content($1::uuid[], $2::int[]) id', [items.map(i => i.id), items.map(i => i.version)]); return { approved: rows.map(x => x.id), skipped: items.length - rows.length }; }); });
  s.post('/api/content/:id/reject', async r => { const { id } = z.object({ id: uid }).parse(r.params), b = z.object({ reason: z.enum(REASONS).nullable().default(null), note: z.string().trim().max(500).default('') }).parse(r.body);
    return user(r, async q => { if (!(await q('select reject_content($1, $2, $3) ok', [id, b.reason, b.note || null]))[0].ok) throw gone(); return { rejected: true }; }); });
  s.post('/api/content/:id/reschedule', async r => { const { id } = z.object({ id: uid }).parse(r.params), { when: t } = z.object({ when }).parse(r.body);
    return user(r, async q => { const [c] = await q('select organization_id from content_items where id = $1', [id]); if (!c) throw gone();
      return (await q(`select reschedule_content($1, ${LOCAL('$2::text', '$3')}) status`, [id, t, c.organization_id]))[0]; }); });
  s.post('/api/content/:id/submit', async r => { const { id } = z.object({ id: uid }).parse(r.params);
    return user(r, async q => { if (!(await q('select submit_content($1) ok', [id]))[0].ok) throw new Problem(409, 'This post is not a draft any more.'); return { submitted: true }; }); });
  s.delete('/api/content/:id', async r => { const { id } = z.object({ id: uid }).parse(r.params);
    return user(r, async q => { if (!(await q('select delete_draft($1) ok', [id]))[0].ok) throw new Problem(409, 'Only drafts and unused posts can be deleted.'); return { deleted: true }; }); });
}
