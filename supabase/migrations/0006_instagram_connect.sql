-- Starting an Instagram connection (requirement IG-4, IG-5). One short-lived, single-use record per attempt.
-- Only a hash of the secret "state" is stored. Server only: no policy, so signed-in users cannot read it.
create table private.connect_attempts (
  state_hash text primary key,
  organization_id uuid not null references public.organizations(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  expires_at timestamptz not null,
  created_at timestamptz not null default now()
);
alter table private.connect_attempts enable row level security;
revoke all on private.connect_attempts from anon, authenticated;
grant all on private.connect_attempts to service_role;
create index on private.connect_attempts(expires_at);
