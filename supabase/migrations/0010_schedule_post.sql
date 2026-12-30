-- Scheduled posting (IG-7, IG-8): a person chooses one approved post, one connected account and a future time (IG-7).
-- Only this and "Post now" link a post to an account, so nothing goes out unless a person asked for that exact post.
-- The posting worker already sends 'scheduled' posts at their time; a post that is more than an hour late is held for review instead (flag_overdue).
create function public.schedule_post(p_item uuid, p_expected int, p_account uuid, p_time timestamptz) returns text
language plpgsql security definer set search_path = '' as $$
declare c public.content_items;
begin
  select * into c from public.content_items where id = p_item and private.can_access_org(organization_id) for update;
  if not found then raise exception 'not found'; end if;
  if c.status in ('scheduled','publishing','published') then raise exception 'already publishing'; end if;
  if c.status <> 'approved' or c.approved_version is distinct from c.current_version or c.current_version <> p_expected then raise exception 'not approved'; end if;
  if p_time < now() + interval '2 minutes' then raise exception 'time must be in the future'; end if;
  if p_time > now() + interval '90 days' then raise exception 'time too far'; end if;
  if not exists (select 1 from public.social_accounts a join public.social_connections k on k.id = a.connection_id
      where a.id = p_account and a.organization_id = c.organization_id and a.status = 'connected' and k.status = 'active') then raise exception 'no account'; end if;
  if not private.can_publish(c.organization_id, p_account) then raise exception 'posting paused'; end if;
  update public.content_items set social_account_id = p_account, delivery = 'automatic', scheduled_at = p_time, status = 'scheduled', attention_reason = null where id = p_item;
  return 'scheduled';
end $$;
-- Takes a scheduled post back to "approved" while it has not started going out. It keeps its approval, loses its account link and posts nothing.
create function public.unschedule_post(p_item uuid) returns text
language plpgsql security definer set search_path = '' as $$
declare st text;
begin
  update public.content_items set status = 'approved', social_account_id = null where id = p_item and status = 'scheduled'
    and scheduled_at > now() + interval '1 minute' and private.can_access_org(organization_id) returning status into st;
  if st is null then raise exception 'already publishing'; end if;
  return st;
end $$;
revoke all on function public.schedule_post, public.unschedule_post from public, anon;
grant execute on function public.schedule_post, public.unschedule_post to authenticated;
