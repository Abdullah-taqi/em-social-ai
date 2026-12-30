import type { FastifyInstance, FastifyRequest } from 'fastify';
import { createHash, randomBytes } from 'node:crypto';
import { z } from 'zod';
import type { Config } from './config.ts'; import type { Db, Q } from './db.ts'; import { Problem } from './app.ts'; import type { makeAuth } from './auth.ts';
const hash = (t: string) => createHash('sha256').update(t).digest('hex');
export const ADMIN_PERMISSIONS = ['manage_admins', 'manage_customers', 'manage_platform'] as const;
type Perm = typeof ADMIN_PERMISSIONS[number];
const FRESH_SECONDS = 30 * 60;   // sensitive actions need a two-step code from the last 30 minutes (ADM-12)

// Super Admin area (ADM-1 to ADM-14). Service identity, so every route sits behind the checks below and every change is logged.
export async function adminRoutes(parent: FastifyInstance, cfg: Config, db: Db, auth: ReturnType<typeof makeAuth>, rateOverride?: number) {
  const twoStepOn = cfg.requireTwoStep ?? cfg.mode === 'supabase', perms = new WeakMap<FastifyRequest, string[]>();
  const need = (r: FastifyRequest, p: Perm) => { if (!perms.get(r)?.includes(p)) throw new Problem(403, 'Your administrator account does not have permission for this.'); };
  const fresh = (r: FastifyRequest) => { if (twoStepOn && (!r.session.mfaAt || Date.now() / 1000 - r.session.mfaAt > FRESH_SECONDS)) throw new Problem(403, 'For safety, please enter your two-step code again, then repeat this.', 'two_step_stale'); };
  const log = (q: Q, r: FastifyRequest, action: string, target: string, detail: object, org: string | null = null) =>
    q(`insert into audit_logs(actor_id, actor_role, organization_id, action, target, detail) values ($1,'super_admin',$2,$3,$4,$5)`, [r.session.userId, org, action, target, JSON.stringify(detail)]);
  const why = z.object({ reason: z.string().trim().min(3).max(500), confirm: z.literal('CONFIRM') }), id = z.object({ id: z.uuid() });
  const perm = z.array(z.enum(ADMIN_PERMISSIONS)).min(1).max(ADMIN_PERMISSIONS.length).transform(a => [...new Set(a)]);

  // Development and test only: stands in for a real two-step code so the rules can be tested. Does not exist in production.
  if (cfg.mode === 'local' && !cfg.production) parent.post('/api/local/two-step', async r => ({ token: await auth.localTwoStep(r.session.userId, z.object({ ageSeconds: z.number().int().min(0).default(0) }).parse(r.body ?? {}).ageSeconds) }));

  // Accepting an invitation is done by a signed-in person who is not yet an administrator, so it sits outside the admin check.
  // The invitation must be open, unexpired, single-use and sent to this account's own email (ADM-11, ADM-12).
  parent.post('/api/admin/accept-invite', { config: { rateLimit: { max: rateOverride ?? 8, timeWindow: '1 minute' } } }, async r => {
    const { token } = z.object({ token: z.string().min(20).max(100) }).parse(r.body);
    return db.asService(async q => {
      const [p] = await q(`select 1 from profiles where id = $1 and status = 'active'`, [r.session.userId]); if (!p) throw new Problem(403, 'Your account is on hold. Please contact support.');
      const [i] = await q('select * from admin_invitations where token_hash = $1 for update', [hash(token)]);
      if (!i || i.accepted_at || i.revoked_at || new Date(i.expires_at) < new Date()) throw new Problem(410, 'This invitation has expired or was already used. Ask for a new one.');
      const [u] = await q('select lower(email) email from private.user_emails() where id = $1', [r.session.userId]);
      if (!u || u.email !== String(i.email).toLowerCase()) throw new Problem(403, 'This invitation was sent to a different email address. Sign in with that address.');
      await q('update admin_invitations set accepted_at = now() where id = $1', [i.id]);
      await q(`insert into platform_admins(user_id, status, permissions, invited_by) values ($1,'active',$2,$3)
        on conflict (user_id) do update set status = 'active', permissions = excluded.permissions, status_reason = null, status_changed_at = now()`, [r.session.userId, i.permissions, i.invited_by]);
      await q(`insert into audit_logs(actor_id, actor_role, action, target, detail) values ($1::uuid,'super_admin','admin.accepted',$2::text,$3)`, [r.session.userId, r.session.userId, JSON.stringify({ permissions: i.permissions, kind: i.kind })]);
      return { ok: true, twoStepNeeded: twoStepOn && !r.session.twoStep };
    });
  });

  await parent.register(async s => {
    s.addHook('preHandler', async (r: FastifyRequest) => {
      const [a] = await db.asService(q => q<{ permissions: string[] }>(`select a.permissions from platform_admins a join profiles p on p.id = a.user_id where a.user_id = $1 and a.status = 'active' and p.status = 'active'`, [r.session.userId]), true);
      if (!a) throw new Problem(404, 'Not found.');   // suspended or removed administrators lose access on the very next request (ADM-14)
      if (twoStepOn && !r.session.twoStep) throw new Problem(403, 'Two-step sign-in is required for the admin area.', 'two_step_needed');
      perms.set(r, a.permissions);
    });
    const change = z.object({ status: z.enum(['active', 'suspended']), reason: z.string().trim().min(3).max(500) });
    s.get('/api/admin', async r => db.asService(async q => ({
      permissions: perms.get(r),
      totals: (await q(`select (select count(*)::int from profiles) users, (select count(*)::int from organizations where status='active') businesses, (select count(*)::int from social_accounts where status='connected') accounts, (select count(*)::int from content_items) content,
        (select coalesce(sum(actual_micros),0)::float/1e6 from usage_ledger) ai_cost_usd, (select count(*)::int from publish_attempts where state in ('failed','uncertain')) failed_posts`))[0],
      settings: (await q('select maintenance_mode, publishing_paused, paid_ai_paused from platform_settings'))[0],
      users: await q(`select p.id, p.full_name, u.email, p.status, p.created_at from profiles p join private.user_emails() u on u.id = p.id order by p.created_at desc limit 200`),
      businesses: await q(`select o.id, o.name, w.name workspace, o.status, o.status_reason, pl.name plan, s.status plan_status from organizations o join workspaces w on w.id=o.workspace_id left join subscriptions s on s.organization_id=o.id left join plans pl on pl.id=s.plan_id order by o.created_at desc limit 200`),
      log: await q(`select l.id, l.action, l.target, l.detail, l.created_at, u.email actor from audit_logs l left join private.user_emails() u on u.id=l.actor_id order by l.id desc limit 20`),
    })));
    s.post('/api/admin/users/:id/status', async r => { need(r, 'manage_customers'); const { id: u } = id.parse(r.params), b = change.parse(r.body); if (u === r.session.userId) throw new Problem(400, 'You cannot suspend yourself.');
      return db.asService(async q => {
        if ((await q('select 1 from platform_admins where user_id = $1', [u])).length) throw new Problem(400, 'This person is an administrator. Use the Administrators page to change their access.');
        const d = await q('update profiles set status=$2 where id=$1 returning id', [u, b.status]); if (!d.length) throw new Problem(404, 'Not found.'); await log(q, r, 'user.' + b.status, u, { reason: b.reason }); return { ok: true }; }); });
    s.post('/api/admin/businesses/:id/status', async r => { need(r, 'manage_customers'); const { id: o } = id.parse(r.params), b = change.parse(r.body);
      return db.asService(async q => {
        const d = await q('update organizations set status=$2, status_reason=$3, status_changed_by=$4 where id=$1 returning workspace_id', [o, b.status, b.reason, r.session.userId]); if (!d.length) throw new Problem(404, 'Not found.');
        await q(`insert into notifications(user_id, organization_id, kind, body) select user_id, $1::uuid, $3, $4::jsonb from (select user_id from workspace_members where workspace_id=$2 union select user_id from organization_members where organization_id=$1) x`, [o, d[0].workspace_id, 'business_' + b.status, JSON.stringify({ reason: b.reason })]);
        await log(q, r, 'business.' + b.status, o, { reason: b.reason }, o); return { ok: true }; }); });
    s.post('/api/admin/settings', async r => { need(r, 'manage_platform'); const b = z.object({ maintenance_mode: z.boolean(), publishing_paused: z.boolean(), paid_ai_paused: z.boolean() }).parse(r.body);
      return db.asService(async q => { await q('update platform_settings set maintenance_mode=$1, publishing_paused=$2, paid_ai_paused=$3, updated_at=now()', [b.maintenance_mode, b.publishing_paused, b.paid_ai_paused]); await log(q, r, 'platform.settings', 'platform', b); return b; }); });

    // ---- Administrators (ADM-12, ADM-13) ----
    s.get('/api/admin/admins', async r => db.asService(async q => ({
      me: r.session.userId, canManage: perms.get(r)?.includes('manage_admins') ?? false,
      admins: await q(`select a.user_id id, u.email, p.full_name, a.status, a.permissions, a.status_reason, a.status_changed_at, a.created_at, i.email invited_by from platform_admins a join profiles p on p.id = a.user_id join private.user_emails() u on u.id = a.user_id left join private.user_emails() i on i.id = a.invited_by order by a.created_at`),
      invitations: await q(`select id, email, permissions, kind, expires_at, created_at from admin_invitations where accepted_at is null and revoked_at is null and expires_at > now() order by created_at desc`),
    })));
    s.post('/api/admin/admins/invite', { config: { rateLimit: { max: rateOverride ?? 10, timeWindow: '1 minute' } } }, async r => { need(r, 'manage_admins'); fresh(r);
      const b = why.extend({ email: z.email().max(200), permissions: perm }).parse(r.body), email = b.email.toLowerCase(), token = randomBytes(32).toString('base64url');
      return db.asService(async q => {
        if ((await q(`select 1 from platform_admins a join private.user_emails() u on u.id = a.user_id where lower(u.email) = $1 and a.status = 'active'`, [email])).length) throw new Problem(409, 'This person is already an administrator.');
        await q('update admin_invitations set revoked_at = now() where lower(email) = $1 and accepted_at is null and revoked_at is null', [email]);
        await q(`insert into admin_invitations(email, permissions, kind, token_hash, invited_by, expires_at) values ($1,$2,'invite',$3,$4, now() + interval '3 days')`, [email, b.permissions, hash(token), r.session.userId]);
        await log(q, r, 'admin.invited', email, { reason: b.reason, permissions: b.permissions });   // never the link or token
        return { link: `${cfg.appUrl}/admin-invite#${token}`, emailed: false, expires_in_days: 3 };   // after "#", so the code never reaches server logs
      }); });
    s.post('/api/admin/invitations/:id/revoke', async r => { need(r, 'manage_admins'); fresh(r); const { id: i } = id.parse(r.params), b = why.parse(r.body);
      return db.asService(async q => { const d = await q('update admin_invitations set revoked_at = now() where id = $1 and accepted_at is null and revoked_at is null returning email', [i]); if (!d.length) throw new Problem(404, 'Not found.');
        await log(q, r, 'admin.invite_revoked', d[0].email, { reason: b.reason }); return { ok: true }; }); });
    s.post('/api/admin/admins/:id/status', async r => { need(r, 'manage_admins'); fresh(r); const { id: u } = id.parse(r.params), b = why.extend({ status: z.enum(['active', 'suspended', 'revoked']) }).parse(r.body);
      if (u === r.session.userId) throw new Problem(400, 'You cannot change your own access. Another administrator can do it.');
      return db.asService(async q => {
        const [cur] = await q('select status from platform_admins where user_id = $1 for update', [u]); if (!cur) throw new Problem(404, 'Not found.');
        if (cur.status === 'revoked' && b.status !== 'revoked') throw new Problem(409, 'Access was removed. Send a new invitation instead.');
        const d = await q('update platform_admins set status=$2, status_reason=$3, status_changed_by=$4, status_changed_at=now() where user_id=$1 returning user_id', [u, b.status, b.reason, r.session.userId]); if (!d.length) throw new Problem(404, 'Not found.');
        await log(q, r, b.status === 'active' ? 'admin.restored' : b.status === 'suspended' ? 'admin.suspended' : 'admin.revoked', u, { reason: b.reason }); return { ok: true }; }); });
    s.post('/api/admin/admins/:id/permissions', async r => { need(r, 'manage_admins'); fresh(r); const { id: u } = id.parse(r.params), b = why.extend({ permissions: perm }).parse(r.body);
      if (u === r.session.userId) throw new Problem(400, 'You cannot change your own access. Another administrator can do it.');
      return db.asService(async q => { const d = await q(`update platform_admins set permissions=$2 where user_id=$1 and status <> 'revoked' returning user_id`, [u, b.permissions]); if (!d.length) throw new Problem(404, 'Not found.');
        await log(q, r, 'admin.permissions_changed', u, { reason: b.reason, permissions: b.permissions }); return { ok: true }; }); });

    // ---- Audit log (ADM-14): newest first, search by words in the action, the person or the reason ----
    s.get('/api/admin/audit', async r => { const { q: term = '', before } = z.object({ q: z.string().max(100).optional(), before: z.coerce.number().int().positive().optional() }).parse(r.query), like = `%${term.toLowerCase().replace(/[%_\\]/g, '\\$&')}%`;
      return db.asService(async q => ({ lines: await q(`select l.id, l.action, l.target, l.detail, l.created_at, l.actor_role, u.email actor from audit_logs l left join private.user_emails() u on u.id = l.actor_id
        where ($1::bigint is null or l.id < $1) and ($2 = '%%' or lower(l.action || ' ' || coalesce(l.target,'') || ' ' || l.detail::text || ' ' || coalesce(u.email,'')) like $2) order by l.id desc limit 100`, [before ?? null, like]) }), true); });
  });
}
