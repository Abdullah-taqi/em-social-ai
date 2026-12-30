-- Super Admin management (ADM-11 to ADM-14). Run after 0010.
-- Administrator rows get a status and permissions; invitations are single-use and stored only as a hash;
-- the last administrator who can manage administrators cannot be removed; the audit log can no longer be changed.
alter table platform_admins
  add column status text not null default 'active' check (status in ('active','suspended','revoked')),
  add column permissions text[] not null default array['manage_admins','manage_customers','manage_platform'],
  add column status_reason text, add column status_changed_by uuid, add column status_changed_at timestamptz, add column invited_by uuid,
  add constraint admin_permissions_known check (permissions <@ array['manage_admins','manage_customers','manage_platform']::text[]);

create table admin_invitations (
  id uuid primary key default gen_random_uuid(),
  email text not null, permissions text[] not null check (cardinality(permissions) > 0 and permissions <@ array['manage_admins','manage_customers','manage_platform']::text[]),
  kind text not null default 'invite' check (kind in ('invite','bootstrap','recovery')),
  token_hash text not null unique, invited_by uuid,
  expires_at timestamptz not null, accepted_at timestamptz, revoked_at timestamptz, created_at timestamptz not null default now()
);
create unique index admin_invitations_one_open on admin_invitations (lower(email)) where accepted_at is null and revoked_at is null;
alter table admin_invitations enable row level security;   -- no policies: only the server (service role) can read or write it
grant select, insert, update on admin_invitations to service_role;

-- A status change or permission change may not leave nobody able to manage administrators.
create function private.keep_one_admin() returns trigger language plpgsql set search_path = '' as $$
declare was boolean := old.status = 'active' and 'manage_admins' = any(old.permissions); still boolean;
begin
  if current_setting('app.admin_recovery', true) = 'on' or not was then return coalesce(new, old); end if;
  still := tg_op = 'UPDATE' and new.status = 'active' and 'manage_admins' = any(new.permissions);
  if still then return new; end if;
  if not exists (select 1 from public.platform_admins a join public.profiles p on p.id = a.user_id
      where a.user_id <> old.user_id and a.status = 'active' and 'manage_admins' = any(a.permissions) and p.status = 'active') then
    raise exception 'last admin';
  end if;
  return coalesce(new, old);
end $$;
create trigger platform_admins_keep_one before update or delete on platform_admins for each row execute function private.keep_one_admin();

-- Nobody, the service role included, can edit or delete a log line.
create function private.audit_is_append_only() returns trigger language plpgsql set search_path = '' as $$
begin raise exception 'the audit log cannot be changed'; end $$;
create trigger audit_logs_append_only before update or delete on audit_logs for each row execute function private.audit_is_append_only();
create trigger audit_logs_no_truncate before truncate on audit_logs for each statement execute function private.audit_is_append_only();

-- One-time set-up and recovery. Only the database owner can run it (the set-up script or the Supabase SQL editor).
-- Returns 'already', 'granted', or 'invite:<token>'. The token is shown once and only its hash is stored.
create function private.bootstrap_admin(p_email text, p_recover boolean default false) returns text
language plpgsql security definer set search_path = '' as $$
declare e text := lower(trim(p_email)); u uuid; tok text; live int; all_perms text[] := array['manage_admins','manage_customers','manage_platform'];
begin
  if e !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' then raise exception 'invalid email'; end if;
  select id into u from auth.users where lower(email) = e;
  select count(*) into live from public.platform_admins a join public.profiles p on p.id = a.user_id where a.status = 'active' and 'manage_admins' = any(a.permissions) and p.status = 'active';
  if live > 0 and not p_recover then
    if u is not null and exists (select 1 from public.platform_admins where user_id = u and status = 'active' and 'manage_admins' = any(permissions)) then return 'already'; end if;
    raise exception 'an administrator already exists';
  end if;
  perform set_config('app.admin_recovery', 'on', true);
  if u is not null then
    insert into public.platform_admins(user_id, status, permissions) values (u, 'active', all_perms)
      on conflict (user_id) do update set status = 'active', permissions = all_perms, status_reason = null, status_changed_at = now();
    insert into public.audit_logs(actor_id, actor_role, action, target, detail) values (null, 'system', case when live > 0 then 'admin.recovered' else 'admin.bootstrapped' end, u::text, jsonb_build_object('email', e));
    return 'granted';
  end if;
  update public.admin_invitations set revoked_at = now() where lower(email) = e and accepted_at is null and revoked_at is null;
  tok := replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', '');
  insert into public.admin_invitations(email, permissions, kind, token_hash, expires_at)
    values (e, all_perms, case when live > 0 then 'recovery' else 'bootstrap' end, encode(sha256(convert_to(tok, 'utf8')), 'hex'), now() + interval '24 hours');
  insert into public.audit_logs(actor_id, actor_role, action, target, detail) values (null, 'system', case when live > 0 then 'admin.recovery_link' else 'admin.bootstrap_link' end, e, '{}'::jsonb);
  return 'invite:' || tok;
end $$;
revoke all on function private.bootstrap_admin from public, anon, authenticated, service_role;
