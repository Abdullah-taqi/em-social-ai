import type { FastifyInstance, FastifyRequest } from 'fastify';
import { createHash, randomBytes } from 'node:crypto';
import { z } from 'zod';
import type { Config } from './config.ts'; import type { Db, Q } from './db.ts'; import { Problem } from './app.ts'; import type { makeAuth } from './auth.ts';
const hash = (t: string) => createHash('sha256').update(t).digest('hex');
export const ADMIN_PERMISSIONS = ['manage_admins', 'manage_customers', 'manage_platform', 'manage_billing'] as const;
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
      settings: (await q('select maintenance_mode, publishing_paused, paid_ai_paused, ai_text_per_month, ai_cap_micros::float ai_cap_micros from platform_settings'))[0],
      users: await q(`select p.id, p.full_name, u.email, p.status, p.created_at from profiles p join private.user_emails() u on u.id = p.id order by p.created_at desc limit 200`),
      businesses: await q(`select o.id, o.name, w.name workspace, o.workspace_id, o.status, o.status_reason, pl.name plan, private.sub_state(s.status, s.starts_at, s.expires_at) plan_status, s.expires_at from organizations o join workspaces w on w.id=o.workspace_id left join workspace_subscriptions s on s.workspace_id=w.id left join plans pl on pl.id=s.plan_id order by o.created_at desc limit 200`),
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
    // ---------- Plans and manual billing (PLN-1, PLN-2, PLN-11 to PLN-15) ----------
    const money = z.number().int().min(0).max(1_000_000_000), when = z.iso.datetime({ offset: true });
    s.get('/api/admin/billing', async r => { need(r, 'manage_billing'); return db.asService(async q => ({
      plans: await q(`select id, code, name, description, price_paise::float price, annual_price_paise::float annual_price, extra_slot_monthly_paise::float extra_monthly, extra_slot_annual_paise::float extra_annual, max_extra_slots, (limits->>'instagram_accounts')::int accounts, active, public from plans order by sort, name`),
      workspaces: await q(`select w.id, w.name, (select string_agg(u.email, ', ') from workspace_members m join private.user_emails() u on u.id = m.user_id where m.workspace_id = w.id) owner,
          (select count(*)::int from organizations o where o.workspace_id = w.id) businesses,
          (select count(*)::int from social_accounts a join organizations o on o.id = a.organization_id where o.workspace_id = w.id and a.status = 'connected') accounts_used,
          p.name plan, s.billing_period, private.sub_state(s.status, s.starts_at, s.expires_at) state, s.complimentary, s.starts_at, s.expires_at, s.agreed_price_paise::float agreed, s.extra_slots,
          (s.limits->>'instagram_accounts')::int + s.extra_slots accounts_allowed, s.notes
        from workspaces w left join workspace_subscriptions s on s.workspace_id = w.id left join plans p on p.id = s.plan_id order by w.created_at desc limit 200`),
      requests: await q(`select x.id, x.workspace_id, w.name workspace, x.kind, x.message, x.created_at, p.name plan, u.email who from plan_requests x join workspaces w on w.id = x.workspace_id left join plans p on p.id = x.plan_id left join private.user_emails() u on u.id = x.requested_by where x.status = 'open' order by x.created_at`),
      payments: await q(`select m.id, m.workspace_id, w.name workspace, m.amount_paise::float amount, m.method, m.reference, m.paid_on, m.status, m.created_at, u.email recorded_by from manual_payments m join workspaces w on w.id = m.workspace_id left join private.user_emails() u on u.id = m.recorded_by order by m.created_at desc limit 50`),
    })); });
    s.post('/api/admin/plan-requests/:id', async r => { need(r, 'manage_billing'); const { id: x } = id.parse(r.params), b = z.object({ status: z.enum(['done', 'dismissed']) }).parse(r.body);
      return db.asService(async q => { const d = await q(`update plan_requests set status=$2, handled_by=$3, handled_at=now() where id=$1 and status='open' returning workspace_id`, [x, b.status, r.session.userId]); if (!d.length) throw new Problem(404, 'Not found, or already handled.');
        await log(q, r, 'plan_request.' + b.status, x, {}); return { ok: true }; }); });
    s.post('/api/admin/plans/:id', async r => { need(r, 'manage_billing'); fresh(r); const { id: pid } = id.parse(r.params);
      const b = why.extend({ name: z.string().trim().min(2).max(60), description: z.string().trim().max(300), price: money, annual_price: money.nullable(), extra_monthly: money.nullable(), extra_annual: money.nullable(), max_extra_slots: z.number().int().min(0).max(100).nullable(), accounts: z.number().int().min(0).max(1000), active: z.boolean(), public: z.boolean() }).parse(r.body);
      return db.asService(async q => {
        const d = await q(`update plans set name=$2, description=$3, price_paise=$4, annual_price_paise=$5, extra_slot_monthly_paise=$6, extra_slot_annual_paise=$7, max_extra_slots=$8, limits = limits || jsonb_build_object('instagram_accounts', $9::int), active=$10, public=$11 where id=$1 returning code`,
          [pid, b.name, b.description, b.price, b.annual_price, b.extra_monthly, b.extra_annual, b.max_extra_slots, b.accounts, b.active, b.public]);
        if (!d.length) throw new Problem(404, 'Not found.');
        await log(q, r, 'plan.edited', pid, { reason: b.reason, code: d[0].code, price: b.price, annual_price: b.annual_price, accounts: b.accounts, active: b.active }); return { ok: true }; }); });
    // Assign, renew or replace a workspace's plan. With mode "paid" the payment received is recorded in the same step.
    s.post('/api/admin/workspaces/:id/plan', async r => { need(r, 'manage_billing'); fresh(r); const { id: w } = id.parse(r.params);
      const b = why.extend({ plan_id: z.uuid(), period: z.enum(['monthly', 'annual']), mode: z.enum(['paid', 'trial', 'complimentary']), agreed: money.optional(), discount: money.default(0), extra_slots: z.number().int().min(0).max(100).default(0), accounts: z.number().int().min(0).max(1000).optional(),
        starts_at: when.optional(), expires_at: when.optional(), notes: z.string().trim().max(500).optional(),
        payment: z.object({ amount: money.refine(n => n > 0), method: z.enum(['upi', 'bank_transfer', 'cash', 'cheque', 'other']), reference: z.string().trim().max(120).optional(), paid_on: z.iso.date() }).optional() }).parse(r.body);
      if (b.mode === 'paid' && !b.payment) throw new Problem(400, 'Please record the payment received, or choose a trial or complimentary period.');
      return db.asService(async q => {
        const [res] = await q(`select private.assign_plan($1::uuid,$2::uuid,$3::uuid,$4,$5,$6::bigint,$7::bigint,$8::int,$9::int,$10::timestamptz,$11::timestamptz,$12) j`,
          [r.session.userId, w, b.plan_id, b.period, b.mode, b.agreed ?? null, b.discount, b.extra_slots, b.accounts ?? null, b.starts_at ?? null, b.expires_at ?? null, b.notes ?? null]);
        if (b.payment) await q(`insert into manual_payments(workspace_id, amount_paise, method, reference, paid_on, billing_period, covers_from, covers_to, notes, recorded_by, verified_by, verified_at) values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$10,now())`,
          [w, b.payment.amount, b.payment.method, b.payment.reference || null, b.payment.paid_on, b.period, res.j.starts_at, res.j.expires_at, b.notes ?? null, r.session.userId]);
        await log(q, r, 'subscription.' + (res.j.extended ? 'renewed' : 'assigned'), w, { reason: b.reason, mode: b.mode, period: b.period, expires_at: res.j.expires_at, agreed_price_paise: res.j.agreed_price_paise, payment: b.payment ? { amount: b.payment.amount, method: b.payment.method } : null });
        return { ...res.j, ok: true }; }); });
    s.post('/api/admin/workspaces/:id/subscription', async r => { need(r, 'manage_billing'); fresh(r); const { id: w } = id.parse(r.params), b = why.extend({ status: z.enum(['active', 'paused', 'cancelled']) }).parse(r.body);
      return db.asService(async q => {
        const d = await q(`update workspace_subscriptions set status=$2, updated_at=now() where workspace_id=$1 returning id`, [w, b.status]); if (!d.length) throw new Problem(404, 'This business owner has no plan yet.');
        await q(`insert into subscription_history(workspace_id, action, detail, actor_id) values ($1,$2,$3,$4)`, [w, 'status.' + b.status, JSON.stringify({ reason: b.reason }), r.session.userId]);
        await log(q, r, 'subscription.' + b.status, w, { reason: b.reason }); return { ok: true }; }); });
    s.post('/api/admin/payments/:id/status', async r => { need(r, 'manage_billing'); fresh(r); const { id: pid } = id.parse(r.params), b = why.extend({ status: z.enum(['rejected', 'refunded']) }).parse(r.body);
      return db.asService(async q => {
        const d = await q(`update manual_payments set status=$2 where id=$1 and status='verified' returning workspace_id`, [pid, b.status]); if (!d.length) throw new Problem(404, 'Not found, or already changed.');
        await log(q, r, 'payment.' + b.status, pid, { reason: b.reason }); return { ok: true }; }); });
    s.post('/api/admin/settings', async r => { need(r, 'manage_platform'); const b = z.object({ maintenance_mode: z.boolean(), publishing_paused: z.boolean(), paid_ai_paused: z.boolean() }).parse(r.body);
      return db.asService(async q => { await q('update platform_settings set maintenance_mode=$1, publishing_paused=$2, paid_ai_paused=$3, updated_at=now()', [b.maintenance_mode, b.publishing_paused, b.paid_ai_paused]); await log(q, r, 'platform.settings', 'platform', b); return b; }); });

    // AI writing limits per business per month (COST-6). Changes are written to the audit log with the old and new values.
    s.post('/api/admin/ai-limits', async r => { need(r, 'manage_platform'); const b = z.object({ ai_text_per_month: z.number().int().min(0).max(100000), ai_cap_inr: z.number().min(0).max(100000) }).parse(r.body);
      return db.asService(async q => { const [old] = await q('select ai_text_per_month, ai_cap_micros::float ai_cap_micros from platform_settings'), micros = Math.round(b.ai_cap_inr / 93.6 * 1e6);
        await q('update platform_settings set ai_text_per_month=$1, ai_cap_micros=$2, updated_at=now()', [b.ai_text_per_month, micros]); await log(q, r, 'platform.ai_limits', 'platform', { from: old, to: { ai_text_per_month: b.ai_text_per_month, ai_cap_micros: micros } }); return { ok: true }; }); });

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
