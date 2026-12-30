-- Access rules and the operations that must be atomic.
-- User requests: the API runs as role "authenticated" with the user's id, so RLS applies.
-- Worker and admin code: role "service_role", server only.

create function private.in_workspace(w uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.workspace_members m join public.profiles p on p.id = m.user_id
    where m.workspace_id = w and m.user_id = auth.uid() and p.status = 'active');
$$;
create function private.can_access_org(o uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.organizations g where g.id = o and private.in_workspace(g.workspace_id))
      or exists (select 1 from public.organization_members m join public.profiles p on p.id = m.user_id
                 where m.organization_id = o and m.user_id = auth.uid() and p.status = 'active');
$$;
create function private.can_view_billing(o uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.organizations g where g.id = o and private.in_workspace(g.workspace_id))
      or exists (select 1 from public.organization_members m
                 where m.organization_id = o and m.user_id = auth.uid() and m.can_view_billing
                   and private.can_access_org(o));
$$;

-- RLS on for every table; no policy means no access.
do $$ declare t record; begin
  for t in select schemaname s, tablename n from pg_tables where schemaname in ('public','private') loop
    execute format('alter table %I.%I enable row level security', t.s, t.n);
  end loop;
end $$;
revoke all on all tables in schema public from anon, authenticated;
revoke all on all functions in schema private from public;
grant usage on schema private to authenticated, service_role;
grant execute on function private.in_workspace, private.can_access_org, private.can_view_billing to authenticated;
grant all on all tables in schema public, private to service_role;
grant usage, select on all sequences in schema public to service_role;

-- Members may read and edit
do $$ declare t text; begin
  foreach t in array array['brand_profiles','brand_preferences','audience_profiles','products'] loop
    execute format('grant select, insert, update, delete on %I to authenticated', t);
    execute format('create policy member_all on %I to authenticated using (private.can_access_org(organization_id)) with check (private.can_access_org(organization_id))', t);
  end loop;
  -- Members may read; changes go through the API or the functions below
  foreach t in array array['master_instruction_versions','media_assets','social_connections','social_accounts',
    'automation_settings','weekly_cycles','content_items','content_versions','content_assets','content_feedback',
    'publish_attempts','post_metrics','account_metrics','usage_allowances','assistant_actions'] loop
    execute format('grant select on %I to authenticated', t);
    execute format('create policy member_read on %I for select to authenticated using (private.can_access_org(organization_id))', t);
  end loop;
end $$;

grant select on templates, profiles, workspaces, workspace_members, organizations, organization_members,
  subscriptions, invoices, invoice_lines, notifications to authenticated;
grant update (full_name, locale) on profiles to authenticated;
grant update (read_at) on notifications to authenticated;
grant update (name, industry, description, website, country, region, business_type, contact_method,
  selling_points, objectives, timezone) on organizations to authenticated;
create policy read_templates on templates for select to authenticated using (active);
create policy own_profile on profiles for select to authenticated using (id = auth.uid());
create policy own_profile_edit on profiles for update to authenticated using (id = auth.uid());
create policy ws_read on workspaces for select to authenticated using (private.in_workspace(id));
create policy ws_members_read on workspace_members for select to authenticated using (private.in_workspace(workspace_id));
create policy org_read on organizations for select to authenticated using (private.can_access_org(id));
create policy org_edit on organizations for update to authenticated using (private.can_access_org(id));
create policy org_members_read on organization_members for select to authenticated using (private.can_access_org(organization_id));
create policy sub_read on subscriptions for select to authenticated using (private.can_view_billing(organization_id));
create policy inv_read on invoices for select to authenticated using (private.in_workspace(workspace_id));
create policy inv_lines_read on invoice_lines for select to authenticated
  using (exists (select 1 from invoices i where i.id = invoice_id and private.in_workspace(i.workspace_id)));
create policy own_notifications on notifications for select to authenticated using (user_id = auth.uid());
create policy own_notifications_edit on notifications for update to authenticated using (user_id = auth.uid());

-- ---------- Approval ----------
-- Approve exactly the versions the user was shown. A post edited meanwhile is skipped, not approved.
create function public.approve_content(p_items uuid[], p_versions int[]) returns setof uuid
language plpgsql security definer set search_path = '' as $$
begin
  if coalesce(cardinality(p_items),0) <> coalesce(cardinality(p_versions),0) then raise exception 'items and versions must match'; end if;
  return query
  with shown as (select * from unnest(p_items, p_versions) as s(id, version)),
  done as (
    update public.content_items c set approved_version = c.current_version, approved_by = auth.uid(), approved_at = now(),
      status = case when c.scheduled_at > now() and c.social_account_id is not null and c.delivery = 'automatic'
                    then 'scheduled' else 'approved' end
    from shown s where c.id = s.id and c.current_version = s.version
      and c.status = 'pending_approval' and private.can_access_org(c.organization_id)
    returning c.id, c.organization_id),
  logged as (insert into public.content_feedback(organization_id, content_item_id, action, user_id)
    select organization_id, id, 'approved', auth.uid() from done)
  select id from done;
end $$;
create function public.reject_content(p_item uuid, p_reason text default null, p_note text default null) returns boolean
language plpgsql security definer set search_path = '' as $$
declare o uuid;
begin
  update public.content_items set status = 'rejected', approved_version = null
   where id = p_item and status in ('draft','pending_approval','approved','scheduled','needs_review')
     and private.can_access_org(organization_id) returning organization_id into o;
  if o is null then return false; end if;
  insert into public.content_feedback(organization_id, content_item_id, action, reason, note, user_id)
    values (o, p_item, 'rejected', p_reason, p_note, auth.uid());
  return true;
end $$;
-- Any change to words or design creates a new version and withdraws approval. Moving the time alone does not.
create function public.save_content_version(p_item uuid, p_expected int, p_hook text, p_caption text, p_cta text,
  p_hashtags text[], p_design jsonb) returns int
language plpgsql security definer set search_path = '' as $$
declare c public.content_items; v int;
begin
  select * into c from public.content_items where id = p_item and private.can_access_org(organization_id) for update;
  if not found then raise exception 'not found'; end if;
  if c.status in ('publishing','published') then raise exception 'already publishing'; end if;
  if c.current_version <> p_expected then raise exception 'edited elsewhere'; end if;
  v := c.current_version + 1;
  insert into public.content_versions(organization_id, content_item_id, version, hook, caption, cta, hashtags, design, created_by)
    values (c.organization_id, p_item, v, p_hook, p_caption, p_cta, coalesce(p_hashtags,'{}'), coalesce(p_design,'{}'), auth.uid());
  insert into public.content_assets select organization_id, content_item_id, v, position, asset_id, role
    from public.content_assets where content_item_id = p_item and version = c.current_version and role <> 'rendered';
  update public.content_items set current_version = v, approved_version = null, approved_by = null, approved_at = null,
    requires_approval = true, status = case when c.status = 'draft' then 'draft' else 'pending_approval' end where id = p_item;
  return v;
end $$;
create function public.reschedule_content(p_item uuid, p_time timestamptz) returns text
language plpgsql security definer set search_path = '' as $$
declare st text;
begin
  if p_time <= now() then raise exception 'time must be in the future'; end if;
  update public.content_items set scheduled_at = p_time, attention_reason = null, status = case
      when status = 'needs_review' then 'pending_approval'
      when status = 'approved' and social_account_id is not null and delivery = 'automatic' then 'scheduled'
      else status end
    where id = p_item and status in ('draft','pending_approval','approved','scheduled','needs_review')
      and private.can_access_org(organization_id) returning status into st;
  if st is null then raise exception 'not found or already publishing'; end if;
  return st;
end $$;
revoke all on function public.approve_content, public.reject_content, public.save_content_version, public.reschedule_content from public, anon;
grant execute on function public.approve_content, public.reject_content, public.save_content_version, public.reschedule_content to authenticated;

-- ---------- Feature control: plan must include it, and no level may switch it off ----------
create function private.feature_enabled(p_feature text, p_org uuid, p_account uuid default null) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.subscriptions s join public.plans p on p.id = s.plan_id
      where s.organization_id = p_org and s.status in ('trialing','active','past_due') and p_feature = any(p.features))
    and not exists (select 1 from public.feature_controls f join public.organizations g on g.id = p_org
      where f.feature = p_feature and not f.enabled and (f.scope = 'platform'
        or (f.scope = 'workspace' and f.scope_id = g.workspace_id)
        or (f.scope = 'organization' and f.scope_id = p_org)
        or (f.scope = 'social_account' and f.scope_id = p_account)));
$$;
create function private.can_publish(p_org uuid, p_account uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select private.feature_enabled('publishing', p_org, p_account) and exists (
    select 1 from public.organizations g join public.workspaces w on w.id = g.workspace_id
      join public.social_accounts a on a.id = p_account and a.organization_id = g.id
      join public.social_connections c on c.id = a.connection_id
      cross join public.platform_settings s
    where g.id = p_org and g.status = 'active' and not g.publishing_paused
      and w.status = 'active' and not w.publishing_paused
      and a.status = 'connected' and not a.publishing_paused and c.status = 'active'
      and not s.publishing_paused and not s.maintenance_mode);
$$;

-- ---------- Publishing queue ----------
-- Overdue items (long pause, outage, reactivation) go to the customer for review, never straight out.
create function private.flag_overdue(p_grace interval default '60 minutes') returns int
language sql security definer set search_path = '' as $$
  with x as (update public.content_items set status = 'needs_review', approved_version = null,
      attention_reason = 'missed_time' where status = 'scheduled' and scheduled_at < now() - p_grace returning 1)
  select count(*)::int from x;
$$;
create function private.claim_due(p_limit int default 10, p_grace interval default '60 minutes')
returns table(item_id uuid, attempt_id uuid)
language plpgsql security definer set search_path = '' as $$
declare r record; a uuid;
begin
  for r in select c.id, c.organization_id from public.content_items c
    where c.status = 'scheduled' and c.delivery = 'automatic'
      and c.scheduled_at <= now() and c.scheduled_at >= now() - p_grace
      and private.can_publish(c.organization_id, c.social_account_id)
    order by c.scheduled_at limit p_limit for update of c skip locked
  loop
    insert into public.publish_attempts(organization_id, content_item_id) values (r.organization_id, r.id)
      on conflict (content_item_id) where state <> 'failed' do nothing returning id into a;
    if a is not null then
      update public.content_items set status = 'publishing' where id = r.id;
      item_id := r.id; attempt_id := a; return next;
    end if;
  end loop;
end $$;

-- ---------- Usage: reserve before calling a provider, settle after ----------
create function private.reserve_usage(p_key text, p_org uuid, p_user uuid, p_metric text, p_qty int,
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
      join public.subscriptions s on s.organization_id = g.id cross join public.platform_settings ps
      where g.id = p_org and g.status = 'active' and not g.generation_paused and w.status = 'active'
        and s.status in ('trialing','active') and not ps.paid_ai_paused and not ps.maintenance_mode)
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
-- Success uses the allowance. Failure returns it to the customer, but any real provider cost is still recorded.
create function private.settle_usage(p_ledger uuid, p_ok boolean, p_actual_micros bigint, p_provider text default null,
  p_model text default null, p_in int default null, p_out int default null) returns boolean
language plpgsql security definer set search_path = '' as $$
declare u public.usage_ledger;
begin
  update public.usage_ledger set status = case when p_ok then 'succeeded' else 'failed' end, actual_micros = p_actual_micros,
    provider = p_provider, model = p_model, input_tokens = p_in, output_tokens = p_out, settled_at = now()
    where id = p_ledger and status = 'reserved' returning * into u;
  if not found then return false; end if;
  perform 1 from public.spend_budgets where id = any(u.budget_ids) order by id for update;
  update public.usage_allowances set reserved = reserved - u.quantity, used = used + case when p_ok then u.quantity else 0 end
    where organization_id = u.organization_id and metric = u.metric and period_start = u.period_start;
  update public.spend_budgets set reserved_micros = reserved_micros - u.estimated_micros,
    used_micros = used_micros + coalesce(p_actual_micros, u.estimated_micros) where id = any(u.budget_ids);
  return true;
end $$;
revoke all on function private.feature_enabled, private.can_publish, private.flag_overdue, private.claim_due,
  private.reserve_usage, private.settle_usage from public, authenticated;
grant execute on function private.feature_enabled, private.can_publish, private.flag_overdue, private.claim_due,
  private.reserve_usage, private.settle_usage to service_role;
