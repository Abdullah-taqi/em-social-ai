import type { FastifyInstance, FastifyRequest } from 'fastify';
import { z } from 'zod';
import type { Config } from './config.ts'; import type { Db, Q } from './db.ts'; import { Problem } from './app.ts';
// Super Admin. Service identity, so every route sits behind the check below and every change is logged.
export async function adminRoutes(parent: FastifyInstance, cfg: Config, db: Db) {
  await parent.register(async s => {
    s.addHook('preHandler', async (r: FastifyRequest) => {
      const [a] = await db.asService(q => q(`select 1 from platform_admins a join profiles p on p.id = a.user_id where a.user_id = $1 and p.status = 'active'`, [r.session.userId]));
      if (!a) throw new Problem(404, 'Not found.');
      if (cfg.mode === 'supabase' && !r.session.twoStep) throw new Problem(403, 'Two-step sign-in is required for the admin area.');
    });
    const log = (q: Q, r: FastifyRequest, action: string, target: string, detail: object, org: string | null = null) =>
      q(`insert into audit_logs(actor_id, actor_role, organization_id, action, target, detail) values ($1,'super_admin',$2,$3,$4,$5)`, [r.session.userId, org, action, target, JSON.stringify(detail)]);
    const change = z.object({ status: z.enum(['active', 'suspended']), reason: z.string().trim().min(3).max(500) }), id = z.object({ id: z.uuid() });
    s.get('/api/admin', async () => db.asService(async q => ({
      totals: (await q(`select (select count(*)::int from profiles) users, (select count(*)::int from organizations where status='active') businesses, (select count(*)::int from social_accounts where status='connected') accounts, (select count(*)::int from content_items) content,
        (select coalesce(sum(actual_micros),0)::float/1e6 from usage_ledger) ai_cost_usd, (select count(*)::int from publish_attempts where state in ('failed','uncertain')) failed_posts`))[0],
      settings: (await q('select maintenance_mode, publishing_paused, paid_ai_paused from platform_settings'))[0],
      users: await q(`select p.id, p.full_name, u.email, p.status, p.created_at from profiles p join private.user_emails() u on u.id = p.id order by p.created_at desc limit 200`),
      businesses: await q(`select o.id, o.name, w.name workspace, o.status, o.status_reason, pl.name plan, s.status plan_status from organizations o join workspaces w on w.id=o.workspace_id left join subscriptions s on s.organization_id=o.id left join plans pl on pl.id=s.plan_id order by o.created_at desc limit 200`),
      log: await q(`select l.id, l.action, l.target, l.detail, l.created_at, u.email actor from audit_logs l left join private.user_emails() u on u.id=l.actor_id order by l.id desc limit 50`),
    })));
    s.post('/api/admin/users/:id/status', async r => { const { id: u } = id.parse(r.params), b = change.parse(r.body); if (u === r.session.userId) throw new Problem(400, 'You cannot suspend yourself.');
      return db.asService(async q => { const d = await q('update profiles set status=$2 where id=$1 returning id', [u, b.status]); if (!d.length) throw new Problem(404, 'Not found.'); await log(q, r, 'user.' + b.status, u, { reason: b.reason }); return { ok: true }; }); });
    s.post('/api/admin/businesses/:id/status', async r => { const { id: o } = id.parse(r.params), b = change.parse(r.body);
      return db.asService(async q => {
        const d = await q('update organizations set status=$2, status_reason=$3, status_changed_by=$4 where id=$1 returning workspace_id', [o, b.status, b.reason, r.session.userId]); if (!d.length) throw new Problem(404, 'Not found.');
        await q(`insert into notifications(user_id, organization_id, kind, body) select user_id, $1::uuid, $3, $4::jsonb from (select user_id from workspace_members where workspace_id=$2 union select user_id from organization_members where organization_id=$1) x`, [o, d[0].workspace_id, 'business_' + b.status, JSON.stringify({ reason: b.reason })]);
        await log(q, r, 'business.' + b.status, o, { reason: b.reason }, o); return { ok: true }; }); });
    s.post('/api/admin/settings', async r => { const b = z.object({ maintenance_mode: z.boolean(), publishing_paused: z.boolean(), paid_ai_paused: z.boolean() }).parse(r.body);
      return db.asService(async q => { await q('update platform_settings set maintenance_mode=$1, publishing_paused=$2, paid_ai_paused=$3, updated_at=now()', [b.maintenance_mode, b.publishing_paused, b.paid_ai_paused]); await log(q, r, 'platform.settings', 'platform', b); return b; }); });
  });
}
