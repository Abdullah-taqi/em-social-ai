-- Makes one planned week of posts for a connected Instagram account. The week is a cycle; its posts are ordinary drafts that still need the customer's approval.
-- Nothing here posts anything, and nothing here links a post to an account: only schedule_post and Post now do that.
create function public.start_week(p_org uuid, p_account uuid, p_week_start date) returns uuid
language plpgsql security definer set search_path = '' as $$
declare i uuid;
begin
  if not private.is_active_user() or not private.can_access_org(p_org) then raise exception 'not found'; end if;
  if not exists (select 1 from public.organizations where id = p_org and status = 'active' and not is_demo) then raise exception 'not allowed'; end if;
  if not exists (select 1 from public.social_accounts a join public.social_connections k on k.id = a.connection_id
      where a.id = p_account and a.organization_id = p_org and a.status = 'connected' and k.status = 'active') then raise exception 'no account'; end if;
  if p_week_start < current_date - 1 or p_week_start > current_date + 21 then raise exception 'week out of range'; end if;
  insert into public.weekly_cycles(organization_id, social_account_id, week_start, status, review_due_at)
    values (p_org, p_account, p_week_start, 'ready_for_review', now() + interval '7 days') on conflict (social_account_id, week_start) do nothing returning id into i;
  if i is null then raise exception 'week exists'; end if;
  return i;
end $$;
create function public.add_to_week(p_cycle uuid, p_item uuid) returns boolean
language plpgsql security definer set search_path = '' as $$
declare o uuid; n int;
begin
  select organization_id into o from public.weekly_cycles where id = p_cycle and private.can_access_org(organization_id);
  if o is null then raise exception 'not found'; end if;
  update public.content_items set cycle_id = p_cycle where id = p_item and organization_id = o and status in ('draft','pending_approval') and cycle_id is null;
  get diagnostics n = row_count; return n = 1;
end $$;
revoke all on function public.start_week, public.add_to_week from public, anon;
grant execute on function public.start_week, public.add_to_week to authenticated;
