-- Weekly plan (STR-8, STR-9, WK-15): how many posts a week, on which days, and when the owner reviews the whole week.
-- One plan per business. Customers read it and change it only through save_weekly_plan.
create table strategy_presets (
  key text primary key check (key in ('recommended')),
  feed_per_week int not null, reels_per_week int not null, stories_per_week int not null, publish_days int[] not null,
  note text not null);
insert into strategy_presets values ('recommended', 3, 2, 5, '{1,2,3,5,6}', 'Common Instagram guidance: a few feed posts, a couple of Reels and Stories on most days. Instagram publishes no required number and nothing here promises growth.');
alter table strategy_presets enable row level security; revoke all on strategy_presets from public, anon, authenticated; grant select on strategy_presets to authenticated;
create policy read_all on strategy_presets for select to authenticated using (true);

create table weekly_plans (
  organization_id uuid primary key references organizations(id) on delete cascade,
  strategy text not null default 'recommended' check (strategy in ('recommended','custom')),
  feed_per_week int not null check (feed_per_week between 0 and 14), reels_per_week int not null check (reels_per_week between 0 and 14), stories_per_week int not null check (stories_per_week between 0 and 35),
  publish_days int[] not null check (cardinality(publish_days) between 1 and 7 and publish_days <@ array[0,1,2,3,4,5,6]),
  review_weekday int not null default 0 check (review_weekday between 0 and 6), review_hour int not null default 18 check (review_hour between 0 and 23),
  check (feed_per_week + reels_per_week between 1 and 14),
  updated_by uuid references auth.users(id) on delete set null, updated_at timestamptz not null default now());
alter table weekly_plans enable row level security; revoke all on weekly_plans from public, anon, authenticated; grant select on weekly_plans to authenticated;
create policy member_read on weekly_plans for select to authenticated using (private.can_access_org(organization_id));

create function public.save_weekly_plan(p_org uuid, p_strategy text, p_feed int, p_reels int, p_stories int, p_days int[], p_review_weekday int, p_review_hour int) returns void language plpgsql security definer set search_path = '' as $$
declare r public.strategy_presets;
begin
  if not private.can_access_org(p_org) then raise exception 'forbidden'; end if;
  if p_strategy = 'recommended' then
    select * into r from public.strategy_presets where key = 'recommended';
    p_feed := r.feed_per_week; p_reels := r.reels_per_week; p_stories := r.stories_per_week; p_days := r.publish_days;
  elsif p_strategy <> 'custom' then raise exception 'invalid'; end if;
  insert into public.weekly_plans(organization_id, strategy, feed_per_week, reels_per_week, stories_per_week, publish_days, review_weekday, review_hour, updated_by)
  values (p_org, p_strategy, p_feed, p_reels, p_stories, (select array_agg(distinct d order by d) from unnest(p_days) d), p_review_weekday, p_review_hour, auth.uid())
  on conflict (organization_id) do update set strategy = excluded.strategy, feed_per_week = excluded.feed_per_week, reels_per_week = excluded.reels_per_week, stories_per_week = excluded.stories_per_week,
    publish_days = excluded.publish_days, review_weekday = excluded.review_weekday, review_hour = excluded.review_hour, updated_by = excluded.updated_by, updated_at = now();
end $$;
revoke all on function public.save_weekly_plan from public, anon; grant execute on function public.save_weekly_plan to authenticated;
