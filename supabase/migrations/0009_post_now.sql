-- "Post now" (IG-7): the only way a post reaches a real Instagram account in the beta. A person presses it on one approved post.
-- It links that post to one connected account and queues it for the posting worker. Nothing else links posts to accounts,
-- so approved posts never go out on a schedule by themselves until that is switched on deliberately.
create function public.post_now(p_item uuid, p_expected int, p_account uuid) returns text
language plpgsql security definer set search_path = '' as $$
declare c public.content_items;
begin
  select * into c from public.content_items where id = p_item and private.can_access_org(organization_id) for update;
  if not found then raise exception 'not found'; end if;
  if c.status in ('scheduled','publishing','published') then raise exception 'already publishing'; end if;
  if c.status <> 'approved' or c.approved_version is distinct from c.current_version or c.current_version <> p_expected then raise exception 'not approved'; end if;
  if not exists (select 1 from public.social_accounts a join public.social_connections k on k.id = a.connection_id
      where a.id = p_account and a.organization_id = c.organization_id and a.status = 'connected' and k.status = 'active') then raise exception 'no account'; end if;
  if not private.can_publish(c.organization_id, p_account) then raise exception 'posting paused'; end if;
  update public.content_items set social_account_id = p_account, delivery = 'automatic', scheduled_at = now(), status = 'scheduled', attention_reason = null where id = p_item;
  return 'scheduled';
end $$;
revoke all on function public.post_now from public, anon;
grant execute on function public.post_now to authenticated;
