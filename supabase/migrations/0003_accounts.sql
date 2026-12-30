-- Phase 1: what signed-in customers may do with accounts, businesses and access.
-- Each function checks the caller itself, so the API never needs the service identity for a customer request.
alter table organizations add column publishing_paused_by_owner boolean not null default false; -- set by the Agency Admin; a client cannot lift it
alter table organizations add column products_summary text;

insert into plans(code, name, price_paise, limits, features) values
 ('starter','Starter',49900,'{"instagram_accounts":1,"posts":12,"reels":4,"stories":8,"ai_images":5,"storage_gb":2}','{publishing,scheduling,ai_text,ai_images,reels,stories,carousels,analytics,uploads}'),
 ('growth','Growth',99900,'{"instagram_accounts":1,"posts":20,"reels":8,"stories":20,"ai_images":15,"storage_gb":5}','{publishing,scheduling,ai_text,ai_images,reels,stories,carousels,analytics,uploads,autopilot}'),
 ('professional','Professional',149900,'{"instagram_accounts":2,"posts":30,"reels":12,"stories":45,"ai_images":40,"storage_gb":15}','{publishing,scheduling,ai_text,ai_images,reels,stories,carousels,analytics,uploads,autopilot,premium_creatives}')
on conflict (code) do nothing;
insert into discount_tiers values (3,10),(6,15),(11,20) on conflict do nothing;

create function private.is_active_user() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.profiles where id = auth.uid() and status = 'active');
$$;
create function private.log(p_action text, p_org uuid, p_ws uuid, p_role text, p_detail jsonb default '{}') returns void
language sql security definer set search_path = '' as $$
  insert into public.audit_logs(actor_id, actor_role, organization_id, workspace_id, action, detail)
  values (auth.uid(), p_role, p_org, p_ws, p_action, p_detail);
$$;

create function public.ensure_profile(p_name text default null) returns text
language plpgsql security definer set search_path = '' as $$
declare s text;
begin
  if auth.uid() is null then raise exception 'not signed in'; end if;
  insert into public.profiles(id, full_name) values (auth.uid(), nullif(trim(p_name),'')) on conflict (id) do nothing;
  select status into s from public.profiles where id = auth.uid(); return s;
end $$;

create function public.create_business(p_name text, p_products text, p_region text, p_country text, p_goal text, p_timezone text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare w uuid; o uuid;
begin
  if not private.is_active_user() then raise exception 'forbidden'; end if;
  if not exists (select 1 from pg_catalog.pg_timezone_names where name = p_timezone) then raise exception 'invalid timezone'; end if;
  perform pg_advisory_xact_lock(hashtextextended(auth.uid()::text, 2));  -- a double click cannot make two workspaces
  select m.workspace_id into w from public.workspace_members m where m.user_id = auth.uid() limit 1;
  if w is null then
    insert into public.workspaces(name) values (p_name) returning id into w;
    insert into public.workspace_members(workspace_id, user_id) values (w, auth.uid());
  elsif exists (select 1 from public.workspaces where id = w and status <> 'active') then raise exception 'suspended'; end if;
  insert into public.organizations(workspace_id, name, products_summary, region, country, objectives, timezone)
    values (w, p_name, p_products, p_region, p_country, array[p_goal], p_timezone) returning id into o;
  insert into public.brand_profiles(organization_id) values (o);
  insert into public.subscriptions(organization_id, plan_id, price_paise, status, trial_ends_at)
    select o, id, price_paise, 'trialing', now() + interval '14 days' from public.plans where code = 'starter';
  perform private.log('business.created', o, w, 'agency_admin');
  return o;
end $$;

create function public.set_business_paused(p_org uuid, p_paused boolean) returns boolean
language plpgsql security definer set search_path = '' as $$
declare g public.organizations; is_owner boolean;
begin
  select * into g from public.organizations where id = p_org and private.can_access_org(id) for update;
  if not found then raise exception 'not found'; end if;
  is_owner := private.in_workspace(g.workspace_id);
  if not p_paused and g.publishing_paused_by_owner and not is_owner then raise exception 'paused by agency'; end if;
  update public.organizations set publishing_paused = p_paused,
    publishing_paused_by_owner = p_paused and (is_owner or publishing_paused_by_owner) where id = p_org;
  perform private.log(case when p_paused then 'publishing.paused' else 'publishing.resumed' end, p_org, g.workspace_id,
    case when is_owner then 'agency_admin' else 'organization_admin' end);
  return p_paused;
end $$;
create function public.set_workspace_paused(p_ws uuid, p_paused boolean) returns boolean
language plpgsql security definer set search_path = '' as $$
begin
  update public.workspaces set publishing_paused = p_paused where id = p_ws and private.in_workspace(id);
  if not found then raise exception 'not found'; end if;
  perform private.log(case when p_paused then 'publishing.paused_all' else 'publishing.resumed_all' end, null, p_ws, 'agency_admin');
  return p_paused;
end $$;

-- ---------- Invitations: only the Agency Admin invites and removes ----------
create function private.owns_org(o uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.organizations g where g.id = o and private.in_workspace(g.workspace_id));
$$;
create function public.create_invitation(p_org uuid, p_email text, p_hash text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare i uuid;
begin
  if not private.owns_org(p_org) then raise exception 'not found'; end if;
  delete from public.invitations where organization_id = p_org and email = lower(p_email) and accepted_at is null;
  insert into public.invitations(organization_id, email, token_hash, invited_by, expires_at)
    values (p_org, lower(p_email), p_hash, auth.uid(), now() + interval '7 days') returning id into i;
  perform private.log('access.invited', p_org, null, 'agency_admin', jsonb_build_object('email', lower(p_email)));
  return i;
end $$;
create function public.accept_invitation(p_hash text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare i public.invitations;
begin
  if not private.is_active_user() then raise exception 'forbidden'; end if;
  select * into i from public.invitations where token_hash = p_hash for update;
  if not found or i.accepted_at is not null or i.expires_at < now() then raise exception 'invitation expired'; end if;
  if i.email <> (select lower(email) from auth.users where id = auth.uid()) then raise exception 'invitation other email'; end if;
  update public.invitations set accepted_at = now() where id = i.id;
  insert into public.organization_members(organization_id, user_id) values (i.organization_id, auth.uid()) on conflict do nothing;
  perform private.log('access.accepted', i.organization_id, null, 'organization_admin');
  return i.organization_id;
end $$;
create function public.list_access(p_org uuid) returns table(kind text, id uuid, email text, can_view_billing boolean)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not private.owns_org(p_org) then raise exception 'not found'; end if;
  return query select 'member', m.user_id, u.email::text, m.can_view_billing from public.organization_members m join auth.users u on u.id = m.user_id where m.organization_id = p_org
    union all select 'invited', v.id, v.email, false from public.invitations v where v.organization_id = p_org and v.accepted_at is null and v.expires_at > now();
end $$;
create function public.remove_access(p_org uuid, p_id uuid) returns boolean
language plpgsql security definer set search_path = '' as $$
begin
  if not private.owns_org(p_org) then raise exception 'not found'; end if;
  delete from public.organization_members where organization_id = p_org and user_id = p_id;
  delete from public.invitations where organization_id = p_org and id = p_id and accepted_at is null;
  perform private.log('access.removed', p_org, null, 'agency_admin', jsonb_build_object('id', p_id));
  return true;
end $$;
create function public.set_billing_access(p_org uuid, p_user uuid, p_allowed boolean) returns boolean
language plpgsql security definer set search_path = '' as $$
begin
  if not private.owns_org(p_org) then raise exception 'not found'; end if;
  update public.organization_members set can_view_billing = p_allowed where organization_id = p_org and user_id = p_user;
  perform private.log('access.billing', p_org, null, 'agency_admin', jsonb_build_object('user', p_user, 'allowed', p_allowed));
  return p_allowed;
end $$;

grant update (products_summary) on organizations to authenticated;
grant select on plans to authenticated;
create policy read_plans on plans for select to authenticated using (true);
revoke all on function private.is_active_user, private.log, private.owns_org from public;
do $$ declare f text; begin
  foreach f in array array['ensure_profile(text)','create_business(text,text,text,text,text,text)','set_business_paused(uuid,boolean)',
    'set_workspace_paused(uuid,boolean)','create_invitation(uuid,text,text)','accept_invitation(text)','list_access(uuid)','remove_access(uuid,uuid)','set_billing_access(uuid,uuid,boolean)'] loop
    execute 'revoke all on function public.'||f||' from public, anon';
    execute 'grant execute on function public.'||f||' to authenticated';
  end loop;
end $$;
-- Admin area: addresses only, never the rest of the sign-in table
create function private.user_emails() returns table(id uuid, email text)
language sql stable security definer set search_path = '' as $$ select u.id, u.email::text from auth.users u $$;
revoke all on function private.user_emails from public;
grant execute on function private.user_emails to service_role;
