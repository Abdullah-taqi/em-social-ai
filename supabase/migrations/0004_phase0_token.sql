-- PHASE 0 ONLY. One encrypted Instagram token so the owner can check, over days, that it keeps working (Phase 0 test 4).
-- Not a customer table: no organization_id, one row only. Reachable by the server's service role alone.
-- Remove with a later migration (drop table public.phase0_token) when Phase 0 has passed.
create table public.phase0_token (
  id int primary key check (id = 1),
  account_id text not null,
  username text not null,
  ciphertext text not null,        -- AES-256-GCM; the key is derived from PHASE0_KEY in Render, never stored here
  expires_in bigint,               -- seconds reported by Meta when the token was issued; null if not reported
  saved_at timestamptz not null default now()
);
alter table public.phase0_token enable row level security;     -- no policy: no access for signed-in users
revoke all on public.phase0_token from anon, authenticated;
grant select, insert, update, delete on public.phase0_token to service_role;
