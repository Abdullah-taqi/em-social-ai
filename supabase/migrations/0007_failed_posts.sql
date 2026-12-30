-- A post Instagram refused ("failed") can be changed (already allowed), moved to a new time (back to waiting for approval) or set aside.
-- Replaces two functions from 0002 with wider status lists. Behaviour for the earlier statuses is unchanged.
create or replace function public.reject_content(p_item uuid, p_reason text default null, p_note text default null) returns boolean
language plpgsql security definer set search_path = '' as $$
declare o uuid;
begin
  update public.content_items set status = 'rejected', approved_version = null
   where id = p_item and status in ('draft','pending_approval','approved','scheduled','needs_review','failed')
     and private.can_access_org(organization_id) returning organization_id into o;
  if o is null then return false; end if;
  insert into public.content_feedback(organization_id, content_item_id, action, reason, note, user_id)
    values (o, p_item, 'rejected', p_reason, p_note, auth.uid());
  return true;
end $$;
create or replace function public.reschedule_content(p_item uuid, p_time timestamptz) returns text
language plpgsql security definer set search_path = '' as $$
declare st text;
begin
  if p_time <= now() then raise exception 'time must be in the future'; end if;
  update public.content_items set scheduled_at = p_time, attention_reason = null, status = case
      when status in ('needs_review','failed') then 'pending_approval'
      when status = 'approved' and social_account_id is not null and delivery = 'automatic' then 'scheduled'
      else status end
    where id = p_item and status in ('draft','pending_approval','approved','scheduled','needs_review','failed')
      and private.can_access_org(organization_id) returning status into st;
  if st is null then raise exception 'not found or already publishing'; end if;
  return st;
end $$;
