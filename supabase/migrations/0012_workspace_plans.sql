-- Workspace plans and manual billing (PLN-1, PLN-2, PLN-11 to PLN-15). Run after 0011.
-- One subscription per workspace. An administrator assigns it and records the money received; nothing is collected automatically.
-- The old one-per-business table "subscriptions" is no longer read by anything.

-- ---------- Administrators get a billing permission ----------
alter table platform_admins drop constraint admin_permissions_known;
alter table platform_admins add constraint admin_permissions_known check (permissions <@ array['manage_admins','manage_customers','manage_platform','manage_billing']::text[]);
alter table platform_admins alter column permissions set default array['manage_admins','manage_customers','manage_platform','manage_billing'];
update platform_admins set permissions = array_append(permissions, 'manage_billing') where 'manage_admins' = any(permissions) and not 'manage_billing' = any(permissions);
alter table admin_invitations drop constraint admin_invitations_permissions_check;
alter table admin_invitations add constraint admin_invitations_permissions_check check (cardinality(permissions) > 0 and permissions <@ array['manage_admins','manage_customers','manage_platform','manage_billing']::text[]);
create or replace function private.bootstrap_admin(p_email text, p_recover boolean default false) returns text
language plpgsql security definer set search_path = '' as $$
declare e text := lower(trim(p_email)); u uuid; tok text; live int; all_perms text[] := array['manage_admins','manage_customers','manage_platform','manage_billing'];
begin
  if e !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' then raise exception 'invalid email'; end if;
  select id into u from auth.users where lower(email) = e;
  select count(*) into live from public.platform_admins a join public.profiles p on p.id = a.user_id where a.status = 'active' and 'manage_admins' = any(a.permissions) and p.status = 'active';
  if live > 0 and not p_recover then
    if u is not null and exists (select 1 from public.platform_admins where user_id = u and status = 'active' and 'manage_admins' = any(permissions)) then return 'already'; end if;
    raise exception 'an administrator already exists';
  end if;
  perform set_config('app.admin_recovery', 'on', true);
  if u is not null then
    insert into public.platform_admins(user_id, status, permissions) values (u, 'active', all_perms)
      on conflict (user_id) do update set status = 'active', permissions = all_perms, status_reason = null, status_changed_at = now();
    insert into public.audit_logs(actor_id, actor_role, action, target, detail) values (null, 'system', case when live > 0 then 'admin.recovered' else 'admin.bootstrapped' end, u::text, jsonb_build_object('email', e));
    return 'granted';
  end if;
  update public.admin_invitations set revoked_at = now() where lower(email) = e and accepted_at is null and revoked_at is null;
  tok := replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', '');
  insert into public.admin_invitations(email, permissions, kind, token_hash, expires_at)
    values (e, all_perms, case when live > 0 then 'recovery' else 'bootstrap' end, encode(sha256(convert_to(tok, 'utf8')), 'hex'), now() + interval '24 hours');
  insert into public.audit_logs(actor_id, actor_role, action, target, detail) values (null, 'system', case when live > 0 then 'admin.recovery_link' else 'admin.bootstrap_link' end, e, '{}'::jsonb);
  return 'invite:' || tok;
end $$;


-- ---------- Plans (all values editable in Admin) ----------
alter table plans add column description text not null default '', add column annual_price_paise bigint check (annual_price_paise >= 0),
  add column extra_slot_monthly_paise bigint check (extra_slot_monthly_paise >= 0), add column extra_slot_annual_paise bigint check (extra_slot_annual_paise >= 0),
  add column max_extra_slots int check (max_extra_slots >= 0), add column public boolean not null default false, add column sort int not null default 100;
update plans set active = false, sort = 900 where code in ('starter','growth','professional');
insert into plans(code, name, description, price_paise, annual_price_paise, extra_slot_monthly_paise, extra_slot_annual_paise, max_extra_slots, limits, features, public, sort) values
 ('em_solo','EM Solo','One Instagram account for one owner. Up to three more accounts can be added.',99900,999900,89900,899900,3,'{"instagram_accounts":1}','{publishing,scheduling,ai_text,ai_images,reels,stories,carousels,analytics,uploads,autopilot,premium_creatives}',true,10),
 ('em_agency_5','EM Agency 5','Five Instagram accounts and the agency overview.',399900,3999900,null,null,null,'{"instagram_accounts":5}','{publishing,scheduling,ai_text,ai_images,reels,stories,carousels,analytics,uploads,autopilot,premium_creatives,agency_dashboard}',true,20),
 ('em_agency_10','EM Agency 10','Ten Instagram accounts and the agency overview.',749900,7499900,null,null,null,'{"instagram_accounts":10}','{publishing,scheduling,ai_text,ai_images,reels,stories,carousels,analytics,uploads,autopilot,premium_creatives,agency_dashboard}',true,30),
 ('em_agency_15','EM Agency 15','Fifteen Instagram accounts and the agency overview.',1049900,10499900,null,null,null,'{"instagram_accounts":15}','{publishing,scheduling,ai_text,ai_images,reels,stories,carousels,analytics,uploads,autopilot,premium_creatives,agency_dashboard}',true,40),
 ('em_agency_20','EM Agency 20','Twenty Instagram accounts and the agency overview.',1299900,12999900,null,null,null,'{"instagram_accounts":20}','{publishing,scheduling,ai_text,ai_images,reels,stories,carousels,analytics,uploads,autopilot,premium_creatives,agency_dashboard}',true,50),
 ('em_enterprise','EM Enterprise','Custom account count and price, set for each customer.',0,0,null,null,null,'{}','{publishing,scheduling,ai_text,ai_images,reels,stories,carousels,analytics,uploads,autopilot,premium_creatives,agency_dashboard}',false,60)
on conflict (code) do nothing;

-- ---------- Subscriptions, one per workspace ----------
-- limits and features are copied from the plan when it is assigned, so editing a plan later changes nothing for existing customers (PLN-14).
create table workspace_subscriptions (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null unique references workspaces(id) on delete cascade,
  plan_id uuid not null references plans(id),
  billing_period text not null check (billing_period in ('monthly','annual')),
  status text not null check (status in ('awaiting_payment','trial','active','paused','cancelled')),
  complimentary boolean not null default false,
  starts_at timestamptz not null, expires_at timestamptz not null, check (expires_at > starts_at),
  list_price_paise bigint not null default 0, discount_paise bigint not null default 0, agreed_price_paise bigint not null default 0,
  extra_slots int not null default 0 check (extra_slots between 0 and 100),
  limits jsonb not null default '{}', features text[] not null default '{}',
  notes text, assigned_by uuid, created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create table subscription_history (
  id bigint generated always as identity primary key,
  workspace_id uuid not null references workspaces(id) on delete cascade,
  action text not null, detail jsonb not null default '{}', actor_id uuid, created_at timestamptz not null default now()
);
create index on subscription_history(workspace_id, id desc);
create table manual_payments (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references workspaces(id) on delete cascade,
  amount_paise bigint not null check (amount_paise > 0), currency text not null default 'INR' check (currency = 'INR'),
  method text not null check (method in ('upi','bank_transfer','cash','cheque','other')),
  reference text, paid_on date not null,
  status text not null default 'verified' check (status in ('verified','rejected','refunded')),
  billing_period text check (billing_period in ('monthly','annual')), covers_from timestamptz, covers_to timestamptz, notes text,
  recorded_by uuid not null, verified_by uuid, verified_at timestamptz, created_at timestamptz not null default now()
);
create unique index manual_payments_one_reference on manual_payments (workspace_id, method, lower(reference)) where reference is not null;   -- the same payment cannot be recorded twice
create index on manual_payments(workspace_id, created_at desc);
alter table workspace_subscriptions enable row level security; alter table subscription_history enable row level security; alter table manual_payments enable row level security;
grant all on workspace_subscriptions, subscription_history, manual_payments to service_role;
grant usage, select on all sequences in schema public to service_role;
grant select on workspace_subscriptions to authenticated;
create policy ws_sub_read on workspace_subscriptions for select to authenticated using (private.in_workspace(workspace_id));

-- ---------- Rules ----------
-- The state a person sees. "Renewal due" and "expired" follow from the dates, so no job is needed.
create function private.sub_state(p_status text, p_starts timestamptz, p_expires timestamptz) returns text
language sql stable set search_path = '' as $$
  select case when p_status in ('awaiting_payment','paused','cancelled') then p_status
    when p_expires <= now() then 'expired' when p_starts > now() then 'scheduled'
    when p_status = 'trial' then 'trial' when p_expires <= now() + interval '7 days' then 'renewal_due' else 'active' end;
$$;
create function private.plan_live(p_workspace uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.workspace_subscriptions s where s.workspace_id = p_workspace and s.status in ('trial','active') and s.starts_at <= now() and s.expires_at > now());
$$;
-- How many more Instagram accounts the workspace may connect. Zero when there is no running plan.
create function private.account_room(p_workspace uuid) returns int
language sql stable security definer set search_path = '' as $$
  select case when not private.plan_live(p_workspace) then 0 else greatest(0,
      coalesce((select (s.limits->>'instagram_accounts')::int + s.extra_slots from public.workspace_subscriptions s where s.workspace_id = p_workspace), 0)
      - (select count(*)::int from public.social_accounts a join public.organizations o on o.id = a.organization_id where o.workspace_id = p_workspace and a.status = 'connected')) end;
$$;
create function private.plan_summary(p_org uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select case when private.can_view_billing(p_org) then (select jsonb_build_object('name', p.name, 'status', private.sub_state(s.status, s.starts_at, s.expires_at), 'starts_at', s.starts_at, 'expires_at', s.expires_at,
      'accounts_allowed', (s.limits->>'instagram_accounts')::int + s.extra_slots,
      'accounts_used', (select count(*)::int from public.social_accounts a join public.organizations o2 on o2.id = a.organization_id where o2.workspace_id = g.workspace_id and a.status = 'connected'))
    from public.organizations g join public.workspace_subscriptions s on s.workspace_id = g.workspace_id join public.plans p on p.id = s.plan_id where g.id = p_org) end;
$$;
revoke all on function private.sub_state, private.plan_live, private.account_room, private.plan_summary from public, anon;
grant execute on function private.sub_state, private.plan_live, private.account_room, private.plan_summary to authenticated, service_role;

-- Plan and features: what is switched on now comes from the workspace's running plan (replaces the per-business check).
create or replace function private.feature_enabled(p_feature text, p_org uuid, p_account uuid default null) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.organizations g join public.workspace_subscriptions s on s.workspace_id = g.workspace_id
      where g.id = p_org and s.status in ('trial','active') and s.starts_at <= now() and s.expires_at > now() and p_feature = any(s.features))
    and not exists (select 1 from public.feature_controls f join public.organizations g on g.id = p_org
      where f.feature = p_feature and not f.enabled and (f.scope = 'platform'
        or (f.scope = 'workspace' and f.scope_id = g.workspace_id)
        or (f.scope = 'organization' and f.scope_id = p_org)
        or (f.scope = 'social_account' and f.scope_id = p_account)));
$$;
create or replace function private.reserve_usage(p_key text, p_org uuid, p_user uuid, p_metric text, p_qty int,
  p_operation text, p_estimate_micros bigint, p_cycle uuid default null, p_item uuid default null)
returns table(ledger_id uuid, outcome text)   -- reserved | duplicate | limit_reached | budget_reached | paused
language plpgsql security definer set search_path = '' as $$
declare l uuid; per date; b uuid[]; over_budget boolean;
begin
  -- Two calls with the same key wait for each other
  perform pg_advisory_xact_lock(hashtextextended(p_key, 1));
  select id into l from public.usage_ledger where idempotency_key = p_key;
  if found then return query select l, 'duplicate'; return; end if;
  if not exists (select 1 from public.organizations g join public.workspaces w on w.id = g.workspace_id
      join public.workspace_subscriptions s on s.workspace_id = g.workspace_id cross join public.platform_settings ps
      where g.id = p_org and g.status = 'active' and not g.generation_paused and w.status = 'active'
        and s.status in ('trial','active') and s.starts_at <= now() and s.expires_at > now() and not ps.paid_ai_paused and not ps.maintenance_mode)
  then return query select null::uuid, 'paused'; return; end if;
  -- Lock budgets first, in a fixed order, so parallel requests queue instead of overspending or deadlocking
  select coalesce(array_agg(x.id),'{}'), coalesce(bool_or(x.used_micros + x.reserved_micros + p_estimate_micros > x.limit_micros), false)
    into b, over_budget from (select s.* from public.spend_budgets s
    where ((s.period = 'day' and s.period_start = current_date)
        or (s.period = 'month' and s.period_start = date_trunc('month', current_date)::date))
      and (s.scope = 'platform' or (s.scope = 'organization' and s.scope_id = p_org)
        or (s.scope = 'workspace' and s.scope_id = (select workspace_id from public.organizations where id = p_org)))
    order by s.id for update) x;
  if over_budget then return query select null::uuid, 'budget_reached'; return; end if;
  select max(period_start) into per from public.usage_allowances
    where organization_id = p_org and metric = p_metric and period_start <= current_date;
  update public.usage_allowances set reserved = reserved + p_qty
    where organization_id = p_org and metric = p_metric and period_start = per
      and used + reserved + p_qty <= limit_qty;
  if not found then return query select null::uuid, 'limit_reached'; return; end if;
  update public.spend_budgets set reserved_micros = reserved_micros + p_estimate_micros where id = any(b);
  insert into public.usage_ledger(idempotency_key, organization_id, user_id, cycle_id, content_item_id, operation,
      metric, quantity, period_start, budget_ids, estimated_micros)
    values (p_key, p_org, p_user, p_cycle, p_item, p_operation, p_metric, p_qty, per, b, p_estimate_micros) returning id into l;
  return query select l, 'reserved';
end $$;

-- Instagram accounts can never exceed plan plus extra slots, whatever code connects them.
create function private.check_account_room() returns trigger language plpgsql security definer set search_path = '' as $$
declare w uuid;
begin
  if new.status <> 'connected' or (tg_op = 'UPDATE' and old.status = 'connected') then return new; end if;
  select workspace_id into w from public.organizations where id = new.organization_id;
  perform pg_advisory_xact_lock(hashtextextended(w::text, 3));
  if private.account_room(w) < 1 then raise exception 'account limit'; end if;
  return new;
end $$;
create trigger social_accounts_room before insert or update of status on social_accounts for each row execute function private.check_account_room();

-- Every new workspace starts a 14-day EM Solo trial (PLN-15).
create function private.start_trial() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  insert into public.workspace_subscriptions(workspace_id, plan_id, billing_period, status, starts_at, expires_at, limits, features, notes)
    select new.id, p.id, 'monthly', 'trial', now(), now() + interval '14 days', p.limits, p.features, 'Free trial' from public.plans p where p.code = 'em_solo' on conflict do nothing;
  return new;
end $$;
create trigger workspaces_trial after insert on workspaces for each row execute function private.start_trial();

-- Existing workspaces keep working: complimentary EM Agency 5 until 31 March 2027 while testing. An administrator can change this any time.
insert into workspace_subscriptions(workspace_id, plan_id, billing_period, status, complimentary, starts_at, expires_at, limits, features, notes)
  select w.id, p.id, 'annual', 'active', true, now(), timestamptz '2027-03-31 23:59:59+05:30', p.limits, p.features, 'Complimentary while testing (set when plans were introduced)'
  from workspaces w cross join plans p where p.code = 'em_agency_5' on conflict do nothing;

-- Assign, renew or replace a plan (PLN-11, PLN-12, PLN-15). Called only by the Admin area.
-- Same plan and period still running: the period is extended from the current expiry. Anything else replaces the plan from the start date.
-- A future start is refused while another plan is running, so periods never overlap.
create function private.assign_plan(p_actor uuid, p_workspace uuid, p_plan uuid, p_period text, p_mode text, p_agreed_paise bigint, p_discount_paise bigint,
  p_extra int, p_accounts int, p_starts timestamptz, p_expires timestamptz, p_notes text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare pl public.plans; cur public.workspace_subscriptions; st timestamptz; ex timestamptz; list bigint; agreed bigint; lim jsonb; acc int; extended boolean := false; stat text;
begin
  select * into pl from public.plans where id = p_plan and active; if not found then raise exception 'plan not found'; end if;
  perform 1 from public.workspaces where id = p_workspace for update; if not found then raise exception 'workspace not found'; end if;
  select * into cur from public.workspace_subscriptions where workspace_id = p_workspace for update;
  if p_extra > 0 and pl.max_extra_slots is not null and p_extra > pl.max_extra_slots then raise exception 'too many extra slots'; end if;
  list := case p_period when 'monthly' then pl.price_paise else pl.annual_price_paise end;
  if list is null then raise exception 'no price for period'; end if;
  list := list + p_extra * coalesce(case p_period when 'monthly' then pl.extra_slot_monthly_paise else pl.extra_slot_annual_paise end, 0);
  agreed := case when p_mode in ('trial','complimentary') then 0 else coalesce(p_agreed_paise, greatest(0, list - p_discount_paise)) end;
  st := coalesce(p_starts, now());
  if found and cur.plan_id = p_plan and cur.billing_period = p_period and cur.status in ('active','trial') and cur.expires_at > now() and p_starts is null and p_mode = 'paid' then
    st := cur.expires_at; extended := true;
  elsif found and cur.status in ('trial','active') and cur.expires_at > now() and st > now() then raise exception 'overlap'; end if;
  ex := coalesce(p_expires, case when p_mode = 'trial' then st + interval '14 days' when p_period = 'monthly' then st + interval '1 month' else st + interval '12 months' end);
  if ex <= st then raise exception 'expiry before start'; end if;
  acc := coalesce(p_accounts, (pl.limits->>'instagram_accounts')::int); if acc is null or acc < 0 then raise exception 'accounts required'; end if;
  lim := pl.limits || jsonb_build_object('instagram_accounts', acc);
  stat := case when p_mode = 'trial' then 'trial' else 'active' end;
  if extended then
    update public.workspace_subscriptions set expires_at = ex, list_price_paise = list, discount_paise = p_discount_paise, agreed_price_paise = agreed, extra_slots = p_extra, limits = lim, features = pl.features,
      status = stat, complimentary = false, notes = coalesce(p_notes, notes), assigned_by = p_actor, updated_at = now() where workspace_id = p_workspace;
  else
    insert into public.workspace_subscriptions(workspace_id, plan_id, billing_period, status, complimentary, starts_at, expires_at, list_price_paise, discount_paise, agreed_price_paise, extra_slots, limits, features, notes, assigned_by)
      values (p_workspace, p_plan, p_period, stat, p_mode = 'complimentary', st, ex, list, p_discount_paise, agreed, p_extra, lim, pl.features, p_notes, p_actor)
    on conflict (workspace_id) do update set plan_id = excluded.plan_id, billing_period = excluded.billing_period, status = excluded.status, complimentary = excluded.complimentary, starts_at = excluded.starts_at, expires_at = excluded.expires_at,
      list_price_paise = excluded.list_price_paise, discount_paise = excluded.discount_paise, agreed_price_paise = excluded.agreed_price_paise, extra_slots = excluded.extra_slots, limits = excluded.limits, features = excluded.features,
      notes = excluded.notes, assigned_by = excluded.assigned_by, updated_at = now();
  end if;
  insert into public.subscription_history(workspace_id, action, detail, actor_id) values (p_workspace, case when extended then 'renewed' else 'assigned' end,
    jsonb_build_object('plan', pl.code, 'period', p_period, 'mode', p_mode, 'starts_at', st, 'expires_at', ex, 'agreed_price_paise', agreed, 'extra_slots', p_extra, 'accounts', acc), p_actor);
  return jsonb_build_object('starts_at', st, 'expires_at', ex, 'extended', extended, 'agreed_price_paise', agreed, 'list_price_paise', list,
    'over_capacity', (select count(*) from public.social_accounts a join public.organizations o on o.id = a.organization_id where o.workspace_id = p_workspace and a.status = 'connected') > acc + p_extra);
end $$;
revoke all on function private.assign_plan from public, anon, authenticated;
grant execute on function private.assign_plan to service_role;
