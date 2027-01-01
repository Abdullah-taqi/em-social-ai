-- Alerts (UX-8, IG-7): tell the people who look after a business, in plain words, when a post did not go out or Instagram access is lost.
-- Done in the database so every way a post can stop (worker, late check, manual) is covered, once per change.
create function private.alert_people(p_org uuid) returns setof uuid
language sql stable security definer set search_path = '' as $$
  select m.user_id from public.organizations o join public.workspace_members m on m.workspace_id = o.workspace_id where o.id = p_org
  union select om.user_id from public.organization_members om where om.organization_id = p_org;
$$;
create function private.alert_post() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.status in ('failed','needs_review') and new.status is distinct from old.status then
    insert into public.notifications(user_id, organization_id, kind, body)
      select u, new.organization_id, 'post_problem', jsonb_build_object('item', new.id, 'reason', new.attention_reason, 'status', new.status, 'format', new.format, 'scheduled_at', new.scheduled_at)
      from private.alert_people(new.organization_id) u join public.profiles p on p.id = u and p.status = 'active';
  end if;
  return new;
end $$;
create trigger content_items_alert after update of status on content_items for each row execute function private.alert_post();
create function private.alert_account() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.status = 'needs_reconnect' and new.status is distinct from old.status then
    insert into public.notifications(user_id, organization_id, kind, body)
      select u, new.organization_id, 'account_reconnect', jsonb_build_object('account', new.username)
      from private.alert_people(new.organization_id) u join public.profiles p on p.id = u and p.status = 'active';
  end if;
  return new;
end $$;
create trigger social_accounts_alert after update of status on social_accounts for each row execute function private.alert_account();
revoke all on function private.alert_people, private.alert_post, private.alert_account from public, anon, authenticated;
