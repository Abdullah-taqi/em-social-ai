// The weekly plan (STR-8, STR-9, WK-15): how many posts, Reels and Stories a week, on which days, and when the owner reviews the whole week.
// "Recommended" numbers come from the database (strategy_presets), never from code or from typed values. The AI plan is not offered until it exists.
import type { FastifyInstance, FastifyRequest } from 'fastify';
import { z } from 'zod';
import type { Db } from './db.ts'; import { Problem } from './app.ts';

export async function planRoutes(s: FastifyInstance, db: Db) {
  const user = <T>(r: FastifyRequest, fn: Parameters<typeof db.asUser<T>>[1]) => db.asUser<T>(r.session.userId, fn, false), id = z.object({ id: z.uuid() });
  const gone = () => new Problem(404, 'We could not find that, or you do not have access to it.');
  const guard = async <T>(p: Promise<T>) => { try { return await p; } catch (e: any) { if (/forbidden/.test(e?.message)) throw gone(); throw e; } };
  const body = z.object({ strategy: z.enum(['recommended', 'custom']), feed: z.number().int().min(0).max(14).default(0), reels: z.number().int().min(0).max(14).default(0), stories: z.number().int().min(0).max(35).default(0),
    days: z.array(z.number().int().min(0).max(6)).min(1).max(7).default([1]), review_weekday: z.number().int().min(0).max(6), review_hour: z.number().int().min(0).max(23) });

  s.get('/api/businesses/:id/plan', async r => { const { id: o } = id.parse(r.params);
    return guard(user(r, async q => { const [b] = await q('select id from organizations where id = $1', [o]); if (!b) throw new Error('forbidden');
      const [preset] = await q(`select feed_per_week feed, reels_per_week reels, stories_per_week stories, publish_days days, note from strategy_presets where key = 'recommended'`);
      const [p] = await q(`select strategy, feed_per_week feed, reels_per_week reels, stories_per_week stories, publish_days days, review_weekday, review_hour from weekly_plans where organization_id = $1`, [o]);
      return { saved: !!p, plan: p ?? { strategy: 'recommended', ...preset, review_weekday: 0, review_hour: 18 }, preset, ai_ready: false }; })); });
  s.put('/api/businesses/:id/plan', async r => { const { id: o } = id.parse(r.params), b = body.parse(r.body);
    if (b.strategy === 'custom' && (b.feed + b.reels < 1 || b.feed + b.reels > 14)) throw new Problem(400, 'Choose between 1 and 14 posts and Reels a week.');
    await guard(user(r, q => q('select public.save_weekly_plan($1,$2,$3,$4,$5,$6,$7,$8)', [o, b.strategy, b.feed, b.reels, b.stories, b.days, b.review_weekday, b.review_hour]))); return { ok: true }; });
}
