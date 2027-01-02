-- AI writing (COST-4 to COST-7, NAT-6, NAT-7): a monthly allowance and a money cap for every business, reserved before each AI call and settled after.
-- The two numbers are platform settings an administrator can change. Placeholders until real costs are measured:
--   100 AI writes per business per month, and a cap of 2,670,000 micro-dollars (about $2.67, roughly Rs 250) of AI cost per business per month.
alter table platform_settings
  add column ai_text_per_month int not null default 100 check (ai_text_per_month between 0 and 100000),
  add column ai_cap_micros bigint not null default 2670000 check (ai_cap_micros >= 0);

-- Called by the signed-in customer's own request. Checks access, creates this month's allowance and cap on first use, then reserves one write.
-- Outcomes: reserved | duplicate | limit_reached | budget_reached | paused | not_in_plan
create function public.ai_reserve(p_org uuid, p_key text, p_estimate_micros bigint) returns table(ledger_id uuid, outcome text)
language plpgsql security definer set search_path = '' as $$
declare lim int; cap bigint; per date := date_trunc('month', current_date)::date;
begin
  if not private.can_access_org(p_org) then raise exception 'forbidden'; end if;
  if p_key is null or length(p_key) not between 8 and 80 or p_estimate_micros is null or p_estimate_micros < 0 or p_estimate_micros > 1000000 then raise exception 'invalid request'; end if;
  if not private.feature_enabled('ai_text', p_org) then return query select null::uuid, 'not_in_plan'; return; end if;
  select ai_text_per_month, ai_cap_micros into lim, cap from public.platform_settings;
  perform pg_advisory_xact_lock(hashtextextended(p_org::text, 5));
  insert into public.usage_allowances(organization_id, metric, period_start, limit_qty) values (p_org, 'ai_text', per, lim)
    on conflict (organization_id, metric, period_start) do update set limit_qty = greatest(excluded.limit_qty, public.usage_allowances.used + public.usage_allowances.reserved);
  insert into public.spend_budgets(scope, scope_id, period_start, period, limit_micros) values ('organization', p_org, per, 'month', cap)
    on conflict (scope, scope_id, period, period_start) do update set limit_micros = excluded.limit_micros;
  return query select * from private.reserve_usage('ai:' || p_org::text || ':' || p_key, p_org, auth.uid(), 'ai_text', 1, 'write_post', p_estimate_micros);
end $$;

-- Success uses the allowance. Failure gives it back; any real cost is still recorded.
create function public.ai_settle(p_ledger uuid, p_ok boolean, p_actual_micros bigint, p_provider text, p_model text, p_in int, p_out int) returns boolean
language plpgsql security definer set search_path = '' as $$
declare o uuid;
begin
  select organization_id into o from public.usage_ledger where id = p_ledger and operation = 'write_post';
  if o is null or not private.can_access_org(o) then raise exception 'forbidden'; end if;
  return private.settle_usage(p_ledger, p_ok, greatest(0, least(coalesce(p_actual_micros, 0), 1000000)), p_provider, p_model, p_in, p_out);
end $$;

-- What the customer sees: writes used this month, how many they have, and whether AI is on for them.
create function public.ai_status(p_org uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare a public.usage_allowances; lim int; per date := date_trunc('month', current_date)::date; on_ boolean;
begin
  if not private.can_access_org(p_org) then raise exception 'forbidden'; end if;
  select ai_text_per_month into lim from public.platform_settings;
  select * into a from public.usage_allowances where organization_id = p_org and metric = 'ai_text' and period_start = per;
  on_ := private.feature_enabled('ai_text', p_org) and not (select paid_ai_paused or maintenance_mode from public.platform_settings);
  return jsonb_build_object('enabled', on_, 'limit', coalesce(a.limit_qty, lim), 'used', coalesce(a.used + a.reserved, 0));
end $$;

revoke all on function public.ai_reserve, public.ai_settle, public.ai_status from public, anon;
grant execute on function public.ai_reserve, public.ai_settle, public.ai_status to authenticated;
