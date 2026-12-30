-- Hand-written posts and the last approval-flow steps (requirements CAL-2, APR flow). Posts are created, submitted and deleted
-- only through these functions; the tables stay read-only for signed-in users.
create function public.create_draft(p_org uuid, p_format text, p_hook text, p_caption text, p_cta text, p_hashtags text[], p_time timestamptz, p_submit boolean)
returns uuid language plpgsql security definer set search_path = '' as $$
declare i uuid;
begin
  if not private.is_active_user() or not private.can_access_org(p_org) then raise exception 'not found'; end if;
  if not exists (select 1 from public.organizations where id = p_org and status = 'active') then raise exception 'suspended'; end if;
  if p_format not in ('image','carousel','reel','story') then raise exception 'invalid format'; end if;
  if char_length(coalesce(p_caption,'')) > 2200 then raise exception 'caption too long'; end if;
  if coalesce(cardinality(p_hashtags),0) > 30 then raise exception 'too many hashtags'; end if;
  if p_time is not null and p_time <= now() then raise exception 'time must be in the future'; end if;
  insert into public.content_items(organization_id, format, status, scheduled_at)
    values (p_org, p_format, case when p_submit then 'pending_approval' else 'draft' end, p_time) returning id into i;
  insert into public.content_versions(organization_id, content_item_id, version, hook, caption, cta, hashtags, created_by)
    values (p_org, i, 1, p_hook, p_caption, p_cta, coalesce(p_hashtags,'{}'), auth.uid());
  return i;
end $$;
create function public.submit_content(p_item uuid) returns boolean language plpgsql security definer set search_path = '' as $$
declare o uuid;
begin
  update public.content_items set status = 'pending_approval' where id = p_item and status = 'draft' and private.can_access_org(organization_id) returning organization_id into o;
  return o is not null;
end $$;
create function public.delete_draft(p_item uuid) returns boolean language plpgsql security definer set search_path = '' as $$
declare o uuid;
begin
  delete from public.content_items where id = p_item and status in ('draft','rejected') and private.can_access_org(organization_id) returning organization_id into o;
  return o is not null;
end $$;
revoke all on function public.create_draft, public.submit_content, public.delete_draft from public, anon;
grant execute on function public.create_draft, public.submit_content, public.delete_draft to authenticated;
