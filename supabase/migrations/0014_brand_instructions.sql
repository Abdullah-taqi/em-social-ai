-- "Tell your AI what you prefer" (BRD-3, BRD-4): every save is a new version, and an old one can be brought back as a new copy.
create function public.save_instructions(p_org uuid, p_body text) returns int
language plpgsql security definer set search_path = '' as $$
declare v int;
begin
  if not private.can_access_org(p_org) then raise exception 'forbidden'; end if;
  if p_body is null or length(trim(p_body)) = 0 or length(p_body) > 5000 then raise exception 'invalid text'; end if;
  perform pg_advisory_xact_lock(hashtextextended(p_org::text, 4));
  select coalesce(max(version), 0) + 1 into v from public.master_instruction_versions where organization_id = p_org;
  insert into public.master_instruction_versions(organization_id, version, body, created_by) values (p_org, v, trim(p_body), auth.uid());
  return v;
end $$;
create function public.restore_instructions(p_org uuid, p_version int) returns int
language plpgsql security definer set search_path = '' as $$
declare b text;
begin
  if not private.can_access_org(p_org) then raise exception 'forbidden'; end if;
  select body into b from public.master_instruction_versions where organization_id = p_org and version = p_version;
  if b is null then raise exception 'version not found'; end if;
  return public.save_instructions(p_org, b);
end $$;
revoke all on function public.save_instructions, public.restore_instructions from public, anon;
grant execute on function public.save_instructions, public.restore_instructions to authenticated;
