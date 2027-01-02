// The week (WK-16, WK-17): one tap makes the whole coming week of drafts from the weekly plan, and one review approves them.
// Nothing here posts anything. Drafts are made as the customer, approved only when the customer taps approve, and only then scheduled through the same rules as "Schedule".
// Words come from the customer's own notes and business summary until AI writing is switched on; nothing is invented.
import type { FastifyInstance, FastifyRequest } from 'fastify';
import { z } from 'zod';
import type { Db } from './db.ts'; import { Problem } from './app.ts'; import type { Config } from './config.ts'; import { linkKey, mediaLink } from './media.ts'; import { upcomingFestivals, todayIn } from './calendar.ts'; import { festival } from './festivals.ts';

export type Slot = { format: 'image' | 'reel' | 'story'; date: string; time: string };
const addDays = (d: string, n: number) => { const x = new Date(d + 'T00:00:00Z'); x.setUTCDate(x.getUTCDate() + n); return x.toISOString().slice(0, 10); };
/** The next Monday after today, in the business's own time zone. */
export const nextMonday = (today: string) => { const w = new Date(today + 'T00:00:00Z').getUTCDay(); return addDays(today, ((8 - w) % 7) || 7); };
const localNow = (tz: string, now = Date.now()) => { try { const p = Object.fromEntries(new Intl.DateTimeFormat('en-CA', { timeZone: tz, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' }).formatToParts(now).map(x => [x.type, x.value])); return `${p.year}-${p.month}-${p.day} ${p.hour}:${p.minute}`; } catch { return new Date(now).toISOString().slice(0, 16).replace('T', ' '); } };

/** Spreads the plan over the week. Days are 0 = Sunday. Pure, so it can be tested without a database. */
export function planSlots(weekStart: string, plan: { feed: number; reels: number; stories: number; days: number[] }, hasVideo: boolean, tz: string, now = Date.now()): { slots: Slot[]; noVideo: boolean } {
  const days = [...new Set(plan.days)].sort((a, b) => ((a + 6) % 7) - ((b + 6) % 7)).map(w => addDays(weekStart, (w + 6) % 7)); if (!days.length) return { slots: [], noVideo: false };
  const pick = (n: number, shift: number) => Array.from({ length: n }, (_, i) => days[Math.min(days.length - 1, Math.floor(((i + shift) * days.length) / Math.max(n, 1)) % days.length)]);
  const times = ['19:00', '12:30', '09:00', '16:00'], seen = new Map<string, number>(), out: Slot[] = [];
  const put = (format: Slot['format'], date: string, base: string) => { const k = date + format, n = seen.get(k) ?? 0; seen.set(k, n + 1); out.push({ format, date, time: n === 0 ? base : times[(n + 1) % times.length] }); };
  for (const d of pick(plan.feed, 0)) put('image', d, '19:00');
  const noVideo = plan.reels > 0 && !hasVideo; if (!noVideo) for (const d of pick(plan.reels, 1)) put('reel', d, '19:00');
  for (let i = 0; i < plan.stories; i++) put('story', days[i % days.length], '12:00');
  const cut = localNow(tz, now + 10 * 60000); return { slots: out.filter(s => `${s.date} ${s.time}` > cut).sort((a, b) => (a.date + a.time).localeCompare(b.date + b.time)), noVideo };
}
const firstLine = (t: string | null | undefined) => { const x = (t ?? '').replace(/\s+/g, ' ').trim(); if (!x) return ''; const m = x.match(/^.{20,220}?[.!?](?=\s|$)/); return (m ? m[0] : x.slice(0, 220)).trim(); };

export async function weekRoutes(s: FastifyInstance, db: Db, cfg: Config, env: Record<string, string | undefined>) {
  const user = <T>(r: FastifyRequest, fn: Parameters<typeof db.asUser<T>>[1], read = false) => db.asUser<T>(r.session.userId, fn, read), id = z.object({ id: z.uuid() }), key = linkKey(env, cfg);
  const gone = () => new Problem(404, 'We could not find that, or you do not have access to it.');
  const guard = async <T>(p: Promise<T>) => { try { return await p; } catch (e: any) { if (/forbidden|not found/.test(e?.message)) throw gone(); throw e; } };

  s.get('/api/businesses/:id/week', async r => { const { id: o } = id.parse(r.params);
    return guard(user(r, async q => { const [org] = await q('select id, timezone, is_demo from organizations where id = $1', [o]); if (!org) throw new Error('forbidden');
      const today = todayIn(org.timezone), start = nextMonday(today);
      const [plan] = await q('select feed_per_week feed, reels_per_week reels, stories_per_week stories, publish_days days, review_weekday, review_hour from weekly_plans where organization_id = $1', [o]),
        [acct] = await q(`select a.id, a.username from social_accounts a join social_connections k on k.id = a.connection_id where a.organization_id = $1 and a.status = 'connected' and k.status = 'active' order by a.username limit 1`, [o]),
        [n] = await q(`select count(*) filter (where media_type = 'image') photos, count(*) filter (where media_type = 'video') videos from media_assets where organization_id = $1 and purpose = 'library' and status = 'ready' and design_meta is null`, [o]),
        [cy] = acct ? await q('select id, status from weekly_cycles where social_account_id = $1 and week_start = $2::date', [acct.id, start]) : [];
      const items = cy ? await q(`select c.id, c.format, c.status, c.scheduled_at, c.current_version, v.hook, v.caption,
          (select ca.asset_id from content_assets ca join media_assets m on m.id = ca.asset_id where ca.content_item_id = c.id and ca.version = c.current_version and ca.role = 'source' and m.media_type = 'image' order by ca.position limit 1) thumb
        from content_items c join content_versions v on v.content_item_id = c.id and v.version = c.current_version where c.cycle_id = $1 order by c.scheduled_at, c.created_at`, [cy.id]) : [];
      return { week_start: start, timezone: org.timezone, demo: org.is_demo, plan_saved: !!plan, plan: plan ?? null, account: acct ?? null, photos: Number(n.photos), videos: Number(n.videos),
        cycle: cy ? { id: cy.id, items: items.map(i => ({ ...i, thumb: i.thumb ? { id: i.thumb, media_type: 'image', url: mediaLink(key, '', i.thumb, 900) } : null })) } : null,
        festivals: upcomingFestivals(start, 7).map(f => ({ id: f.id, date: f.date, label: festival(f.id).label })) }; }, true)); });

  s.post('/api/businesses/:id/week', async r => { const { id: o } = id.parse(r.params);
    return guard(user(r, async q => { const [org] = await q('select timezone, name, products_summary, description, is_demo from organizations where id = $1', [o]); if (!org) throw new Error('forbidden');
      if (org.is_demo) throw new Problem(400, 'A sample business cannot make a week. Make a real business first.');
      const [plan] = await q('select feed_per_week feed, reels_per_week reels, stories_per_week stories, publish_days days from weekly_plans where organization_id = $1', [o]); if (!plan) throw new Problem(400, 'Please choose your weekly plan first.');
      const [acct] = await q(`select a.id from social_accounts a join social_connections k on k.id = a.connection_id where a.organization_id = $1 and a.status = 'connected' and k.status = 'active' order by a.username limit 1`, [o]); if (!acct) throw new Problem(400, 'Please connect Instagram first.');
      const pics = await q(`select m.id, m.media_type, m.user_note, (select count(*) from content_assets ca where ca.asset_id = m.id) used from media_assets m where m.organization_id = $1 and m.purpose = 'library' and m.status = 'ready' and m.design_meta is null order by used, m.created_at desc limit 200`, [o]);
      const imgs = pics.filter(p => p.media_type === 'image'), vids = pics.filter(p => p.media_type === 'video'); if (!imgs.length) throw new Problem(400, 'Please add at least one photo first.');
      const start = nextMonday(todayIn(org.timezone)), { slots, noVideo } = planSlots(start, plan, vids.length > 0, org.timezone);
      if (!slots.length) throw new Problem(400, 'Your plan has nothing to make for that week. Check your plan in Settings.');
      let cycle: string; try { cycle = (await q('select public.start_week($1, $2, $3::date) id', [o, acct.id, start]))[0].id; } catch (e: any) { if (/week exists/.test(e?.message)) throw new Problem(409, 'This week is already made. Open it to review it.'); if (/not allowed/.test(e?.message)) throw new Problem(403, 'This business cannot make a week.'); throw e; }
      const fallback = firstLine(org.products_summary) || firstLine(org.description) || org.name; let i = 0, v = 0;
      for (const sl of slots) {
        const asset = sl.format === 'reel' ? vids[v++ % vids.length] : imgs[i++ % imgs.length], words = sl.format === 'story' ? '' : firstLine(asset.user_note) || fallback;
        const item = (await q(`select public.create_draft($1, $2, '', $3, '', '{}', ((($4 || ' ' || $5)::timestamp) at time zone $6), false) id`, [o, sl.format, words, sl.date, sl.time, org.timezone]))[0].id;
        await q('select public.set_content_media($1, 1, $2::uuid[])', [item, [asset.id]]); await q('select public.submit_content($1)', [item]); await q('select public.add_to_week($1, $2)', [cycle, item]);
      }
      return { cycle, made: slots.length, no_video: noVideo }; })); });

  s.post('/api/businesses/:id/week/approve', async r => { const { id: o } = id.parse(r.params), b = z.object({ cycle: z.uuid(), items: z.array(z.object({ id: z.uuid(), version: z.number().int().min(1) })).min(1).max(60) }).parse(r.body);
    const ctx = await guard(user(r, async q => { const [cy] = await q('select social_account_id from weekly_cycles where id = $1 and organization_id = $2', [b.cycle, o]); if (!cy) throw new Error('forbidden');
      const mine = await q('select id from content_items where cycle_id = $1 and id = any($2::uuid[])', [b.cycle, b.items.map(x => x.id)]); return { account: cy.social_account_id as string, ok: new Set(mine.map(x => x.id as string)) }; }, true));
    const items = b.items.filter(x => ctx.ok.has(x.id)); if (!items.length) throw gone();
    const done = await guard(user(r, async q => (await q('select * from public.approve_content($1::uuid[], $2::int[])', [items.map(x => x.id), items.map(x => x.version)])).map(x => (x.approve_content ?? Object.values(x)[0]) as string)));
    const out = { approved: done.length, scheduled: 0, waiting: [] as { id: string; why: string }[], changed: items.length - done.length };
    for (const item of done) {   // each one on its own, so one refusal never undoes the others
      const v = items.find(x => x.id === item)!, row = await user(r, async q => (await q('select scheduled_at, current_version from content_items where id = $1', [item]))[0], true);
      try { await user(r, q => q('select public.schedule_post($1, $2, $3, $4) ', [item, row.current_version, ctx.account, row.scheduled_at])); out.scheduled++; void v; }
      catch (e: any) { out.waiting.push({ id: item, why: /posting paused/.test(e?.message) ? 'paused' : /time/.test(e?.message) ? 'time' : 'other' }); } }
    return out; });
}
