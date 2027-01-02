-- Learning likes and dislikes (LRN-1..LRN-5, BRD-9, BRD-10). Only fixed words from our own lists are kept, never customer text.
alter table media_assets add column design_meta jsonb;   -- for festival designs: {festival, look, layout, format}

create table taste_signals (
  organization_id uuid not null references organizations(id) on delete cascade,
  trait text not null check (trait ~ '^[a-z_]{3,20}:[a-z_]{2,40}$'),
  likes int not null default 0 check (likes >= 0), dislikes int not null default 0 check (dislikes >= 0),
  updated_at timestamptz not null default now(),
  primary key (organization_id, trait));
create table taste_rules (
  organization_id uuid not null references organizations(id) on delete cascade,
  trait text not null check (trait ~ '^[a-z_]{3,20}:[a-z_]{2,40}$'),
  mode text not null check (mode in ('prefer','avoid')),
  created_by uuid references auth.users(id) on delete set null, created_at timestamptz not null default now(),
  primary key (organization_id, trait));
alter table taste_signals enable row level security; alter table taste_rules enable row level security;
revoke all on taste_signals, taste_rules from public, anon, authenticated;
grant select on taste_signals, taste_rules to authenticated;
create policy member_read on taste_signals for select to authenticated using (private.can_access_org(organization_id));
create policy member_read on taste_rules for select to authenticated using (private.can_access_org(organization_id));

-- The traits of a post: its type, caption length, and (for a festival design) festival, look and layout.
create function private.post_traits(p_item uuid) returns table(trait text, kind text) language sql stable security definer set search_path = '' as $$
  with c as (select i.format, v.caption, i.current_version, i.id, i.organization_id from public.content_items i join public.content_versions v on v.content_item_id = i.id and v.version = i.current_version where i.id = p_item),
  d as (select m.design_meta from c join public.content_assets a on a.content_item_id = c.id and a.version = c.current_version join public.media_assets m on m.organization_id = a.organization_id and m.id = a.asset_id where m.design_meta is not null limit 1)
  select 'format:' || c.format, 'format' from c
  union all select 'caption:' || case when length(c.caption) < 80 then 'short' when length(c.caption) < 220 then 'medium' else 'long' end, 'caption' from c where length(coalesce(c.caption, '')) > 0
  union all select 'festival:' || (d.design_meta->>'festival'), 'festival' from d where d.design_meta->>'festival' ~ '^[a-z_]{2,40}$'
  union all select 'look:' || (d.design_meta->>'look'), 'look' from d where d.design_meta->>'look' ~ '^[a-z_]{2,40}$'
  union all select 'layout:' || (d.design_meta->>'layout'), 'layout' from d where d.design_meta->>'layout' ~ '^[a-z_]{2,40}$'
$$;
-- Every approval and rejection teaches. The reason says which traits the customer meant.
create function private.learn_from_feedback() returns trigger language plpgsql security definer set search_path = '' as $$
declare kinds text[];
begin
  if new.action = 'approved' then kinds := array['format','caption','festival','look','layout'];
  elsif new.action = 'rejected' then
    kinds := case new.reason when 'design_style' then array['look','layout'] when 'poor_caption' then array['caption'] when 'unnatural' then array['caption']
      when 'wrong_audience' then array['format','caption','festival','look','layout'] when 'repetitive' then array['format','caption','festival','look','layout']
      when 'other' then array['format','caption','festival','look','layout'] when null then array['format','caption','festival','look','layout'] else array[]::text[] end;
  else return new; end if;
  insert into public.taste_signals(organization_id, trait, likes, dislikes)
    select new.organization_id, t.trait, (new.action = 'approved')::int, (new.action = 'rejected')::int from private.post_traits(new.content_item_id) t where t.kind = any(kinds)
  on conflict (organization_id, trait) do update set likes = public.taste_signals.likes + excluded.likes, dislikes = public.taste_signals.dislikes + excluded.dislikes, updated_at = now();
  return new;
end $$;
create trigger learn_from_feedback after insert on content_feedback for each row execute function private.learn_from_feedback();

-- The customer's choices: accept a rule, remove a rule, forget one item, forget everything. Accepting is only possible for something actually learned.
create function public.set_taste_rule(p_org uuid, p_trait text, p_mode text) returns void language plpgsql security definer set search_path = '' as $$
begin
  if not private.can_access_org(p_org) then raise exception 'forbidden'; end if;
  if p_mode not in ('prefer','avoid') then raise exception 'invalid'; end if;
  if not exists (select 1 from public.taste_signals where organization_id = p_org and trait = p_trait and (p_mode = 'avoid' and dislikes >= 2 and likes = 0 or p_mode = 'prefer' and likes >= 3 and dislikes = 0)) then raise exception 'not learned'; end if;
  insert into public.taste_rules(organization_id, trait, mode, created_by) values (p_org, p_trait, p_mode, auth.uid())
  on conflict (organization_id, trait) do update set mode = excluded.mode, created_by = excluded.created_by, created_at = now();
end $$;
create function public.forget_taste(p_org uuid, p_trait text default null) returns int language plpgsql security definer set search_path = '' as $$
declare n int;
begin
  if not private.can_access_org(p_org) then raise exception 'forbidden'; end if;
  delete from public.taste_rules where organization_id = p_org and (p_trait is null or trait = p_trait);
  delete from public.taste_signals where organization_id = p_org and (p_trait is null or trait = p_trait);
  get diagnostics n = row_count; return n;
end $$;
create function public.remove_taste_rule(p_org uuid, p_trait text) returns void language plpgsql security definer set search_path = '' as $$
begin
  if not private.can_access_org(p_org) then raise exception 'forbidden'; end if;
  delete from public.taste_rules where organization_id = p_org and trait = p_trait;
end $$;
revoke all on function public.set_taste_rule, public.forget_taste, public.remove_taste_rule from public, anon;
grant execute on function public.set_taste_rule, public.forget_taste, public.remove_taste_rule to authenticated;
