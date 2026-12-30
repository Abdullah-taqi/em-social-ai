-- Media library (MED-1, MED-3, MED-4, MED-6): files are kept privately in the database for the beta, behind a small storage layer
-- that can move to object storage later. Customers never read or write this table directly; the server checks access first.
alter table media_assets add column original_name text;

create table private.media_blobs (
  asset_id uuid primary key,
  organization_id uuid not null,
  data bytea not null,
  foreign key (organization_id, asset_id) references media_assets(organization_id, id) on delete cascade
);
alter table private.media_blobs enable row level security;
revoke all on private.media_blobs from public, anon, authenticated;
grant select, insert, delete on private.media_blobs to service_role;

-- Attach pictures or videos to a post. A change to the media is a change to the design: new version, approval withdrawn (CAL-2).
create function public.set_content_media(p_item uuid, p_expected int, p_assets uuid[]) returns int
language plpgsql security definer set search_path = '' as $$
declare c public.content_items; v int; n int; imgs int; vids int; fits boolean;
begin
  select * into c from public.content_items where id = p_item and private.can_access_org(organization_id) for update;
  if not found then raise exception 'not found'; end if;
  if c.status in ('publishing','published') then raise exception 'already publishing'; end if;
  if c.current_version <> p_expected then raise exception 'edited elsewhere'; end if;
  p_assets := coalesce(p_assets, '{}');
  if cardinality(p_assets) <> (select count(distinct x) from unnest(p_assets) x) then raise exception 'media not allowed'; end if;
  select count(*), count(*) filter (where media_type = 'image'), count(*) filter (where media_type = 'video') into n, imgs, vids
    from public.media_assets where organization_id = c.organization_id and id = any(p_assets) and status = 'ready' and purpose = 'library';
  if n <> cardinality(p_assets) then raise exception 'media not allowed'; end if;
  fits := case c.format when 'image' then (imgs = cardinality(p_assets) and n <= 1)
      when 'carousel' then (imgs = cardinality(p_assets) and n <= 10)
      when 'reel' then (vids = cardinality(p_assets) and n <= 1)
      when 'story' then (n <= 1) else false end;
  if not fits then raise exception 'media not allowed'; end if;
  v := c.current_version + 1;
  insert into public.content_versions(organization_id, content_item_id, version, hook, caption, cta, hashtags, design, created_by)
    select organization_id, content_item_id, v, hook, caption, cta, hashtags, design, auth.uid() from public.content_versions where content_item_id = p_item and version = c.current_version;
  insert into public.content_assets(organization_id, content_item_id, version, position, asset_id, role)
    select c.organization_id, p_item, v, ord - 1, a, 'source' from unnest(p_assets) with ordinality as t(a, ord);
  update public.content_items set current_version = v, approved_version = null, approved_by = null, approved_at = null, attention_reason = null,
    requires_approval = true, status = case when c.status = 'draft' then 'draft' else 'pending_approval' end where id = p_item;
  return v;
end $$;
revoke all on function public.set_content_media from public, anon;
grant execute on function public.set_content_media to authenticated;
