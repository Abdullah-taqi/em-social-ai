-- Customers ask for a renewal or plan change; an administrator answers in Admin (PLN-16). Asking changes nothing by itself.
create table plan_requests (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references workspaces(id) on delete cascade,
  requested_by uuid not null references profiles(id),
  kind text not null check (kind in ('renew','upgrade','downgrade','extra_account','other')),
  plan_id uuid references plans(id),
  message text check (length(message) <= 500),
  status text not null default 'open' check (status in ('open','done','dismissed')),
  handled_by uuid, handled_at timestamptz, created_at timestamptz not null default now()
);
create unique index plan_requests_one_open on plan_requests (workspace_id, kind) where status = 'open';   -- a double click makes one request
alter table plan_requests enable row level security;
grant all on plan_requests to service_role; grant select on plan_requests to authenticated;
create policy plan_requests_read on plan_requests for select to authenticated using (private.in_workspace(workspace_id));

create function public.request_plan_change(p_org uuid, p_kind text, p_plan uuid, p_message text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare w uuid; r uuid;
begin
  select workspace_id into w from public.organizations where id = p_org;
  if w is null or not private.in_workspace(w) then raise exception 'forbidden'; end if;   -- only the business owner, not invited clients
  if p_plan is not null and not exists (select 1 from public.plans where id = p_plan and active and public) then raise exception 'plan not found'; end if;
  insert into public.plan_requests(workspace_id, requested_by, kind, plan_id, message) values (w, auth.uid(), p_kind, p_plan, nullif(trim(p_message), ''))
    on conflict (workspace_id, kind) where status = 'open' do update set plan_id = excluded.plan_id, message = excluded.message returning id into r;
  return r;
end $$;
revoke all on function public.request_plan_change from public, anon; grant execute on function public.request_plan_change to authenticated;
