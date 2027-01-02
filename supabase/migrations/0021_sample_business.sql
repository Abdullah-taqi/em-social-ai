-- Sample business (UX-17): a clearly marked business with a month of made-up activity so the owner can see the screens filled in.
-- It can never post: publishing is refused for it in the database itself, whatever its posts say.
alter table organizations add column is_demo boolean not null default false;

create or replace function private.can_publish(p_org uuid, p_account uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select private.feature_enabled('publishing', p_org, p_account) and exists (
    select 1 from public.organizations g join public.workspaces w on w.id = g.workspace_id
      join public.social_accounts a on a.id = p_account and a.organization_id = g.id
      join public.social_connections c on c.id = a.connection_id
      cross join public.platform_settings s
    where g.id = p_org and g.status = 'active' and not g.publishing_paused and not g.is_demo
      and w.status = 'active' and not w.publishing_paused
      and a.status = 'connected' and not a.publishing_paused and c.status = 'active'
      and not s.publishing_paused and not s.maintenance_mode);
$$;
-- Backstop: even a direct change can never start publishing for a sample business.
create function private.no_sample_publish() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.status = 'publishing' and exists (select 1 from public.organizations where id = new.organization_id and is_demo) then raise exception 'sample business'; end if;
  return new;
end $$;
create trigger no_sample_publish before insert or update of status on content_items for each row execute function private.no_sample_publish();

create function public.create_sample_business(p_timezone text) returns uuid language plpgsql security definer set search_path = '' as $$
declare w uuid; o uuid;
begin
  if not private.is_active_user() then raise exception 'forbidden'; end if;
  if not exists (select 1 from pg_catalog.pg_timezone_names where name = p_timezone) then raise exception 'invalid timezone'; end if;
  perform pg_advisory_xact_lock(hashtextextended(auth.uid()::text, 2));
  select m.workspace_id into w from public.workspace_members m where m.user_id = auth.uid() limit 1;
  if w is null then raise exception 'forbidden'; end if;
  if exists (select 1 from public.organizations where workspace_id = w and is_demo) then raise exception 'already'; end if;
  insert into public.organizations(workspace_id, name, products_summary, region, country, objectives, timezone, is_demo)
    values (w, 'Sample Brass Studio', 'Handmade brass home decor and gifts', 'Moradabad', 'India', array['sales'], p_timezone, true) returning id into o;
  insert into public.brand_profiles(organization_id) values (o);
  insert into public.subscriptions(organization_id, plan_id, price_paise, status, trial_ends_at)
    select o, id, price_paise, 'trialing', now() + interval '14 days' from public.plans where code = 'starter';
  return o;
end $$;

-- Fills a new sample business once. p_items: [{format,status,at,hook,caption,cta,hashtags[],asset,feedback,reason}], assets already saved in its media.
create function public.seed_sample_business(p_org uuid, p_profile jsonb, p_items jsonb) returns int language plpgsql security definer set search_path = '' as $$
declare conn uuid; acct uuid; it jsonb; i uuid; n int := 0; st text;
begin
  if not private.can_access_org(p_org) or not exists (select 1 from public.organizations where id = p_org and is_demo) then raise exception 'forbidden'; end if;
  if exists (select 1 from public.content_items where organization_id = p_org) then raise exception 'already'; end if;
  update public.organizations set description = p_profile->>'description', tagline = p_profile->>'tagline', theme_colour = p_profile->>'theme_colour' where id = p_org;
  update public.brand_profiles set tone = p_profile->>'tone', visual_style = p_profile->>'visual_style' where organization_id = p_org;
  insert into public.weekly_plans(organization_id, strategy, feed_per_week, reels_per_week, stories_per_week, publish_days, updated_by)
    select p_org, 'recommended', feed_per_week, reels_per_week, stories_per_week, publish_days, auth.uid() from public.strategy_presets where key = 'recommended';
  insert into public.social_connections(organization_id, status) values (p_org, 'active') returning id into conn;
  insert into public.social_accounts(organization_id, connection_id, external_id, username) values (p_org, conn, 'sample-' || p_org::text, 'sample.brass.studio') returning id into acct;
  for it in select * from jsonb_array_elements(p_items) loop
    st := it->>'status';
    if st not in ('draft','pending_approval','approved','scheduled','published','rejected','needs_review') then raise exception 'invalid'; end if;
    insert into public.content_items(organization_id, format, status, scheduled_at, published_at, external_post_id, social_account_id, approved_version, approved_by, approved_at, attention_reason, created_at)
      values (p_org, it->>'format', st, (it->>'at')::timestamptz, case when st = 'published' then (it->>'at')::timestamptz end,
        case when st = 'published' then 'sample-' || gen_random_uuid()::text end,
        case when st in ('scheduled','published') then acct end,
        case when st in ('approved','scheduled','published') then 1 end, case when st in ('approved','scheduled','published') then auth.uid() end,
        case when st in ('approved','scheduled','published') then (it->>'at')::timestamptz - interval '2 day' end,
        case when st = 'needs_review' then 'missed_time' end, least((it->>'at')::timestamptz - interval '3 day', now()))
      returning id into i;
    insert into public.content_versions(organization_id, content_item_id, version, hook, caption, cta, hashtags, created_by)
      values (p_org, i, 1, it->>'hook', it->>'caption', it->>'cta', coalesce(array(select jsonb_array_elements_text(it->'hashtags')), '{}'), auth.uid());
    if it->>'asset' is not null then
      insert into public.content_assets(organization_id, content_item_id, version, position, asset_id) values (p_org, i, 1, 0, (it->>'asset')::uuid);
    end if;
    if it->>'feedback' in ('approved','rejected') then
      insert into public.content_feedback(organization_id, content_item_id, action, reason, user_id) values (p_org, i, it->>'feedback', it->>'reason', auth.uid());
    end if;
    n := n + 1;
  end loop;
  return n;
end $$;

create function public.delete_sample_business(p_org uuid) returns boolean language plpgsql security definer set search_path = '' as $$
begin
  if not private.can_access_org(p_org) or not exists (select 1 from public.organizations where id = p_org and is_demo) then raise exception 'forbidden'; end if;
  delete from public.content_items where organization_id = p_org;   -- first, so pictures are not held by posts
  delete from public.organizations where id = p_org and is_demo;
  return true;
end $$;
revoke all on function public.create_sample_business, public.seed_sample_business, public.delete_sample_business from public, anon;
grant execute on function public.create_sample_business, public.seed_sample_business, public.delete_sample_business to authenticated;
