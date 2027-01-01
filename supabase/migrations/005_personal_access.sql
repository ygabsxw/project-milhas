-- O primeiro login verificado provisiona um espaço individual.
create function public.ensure_workspace()
returns boolean language plpgsql security definer set search_path = '' as $$
declare
  member_id uuid := auth.uid();
  workspace_id uuid;
  account_name text;
  active_membership boolean;
begin
  if member_id is null then return false; end if;

  perform pg_advisory_xact_lock(hashtextextended(member_id::text, 0));
  select m.active into active_membership
    from public.family_members m where m.user_id = member_id;
  if found then return active_membership; end if;

  select left(nullif(btrim(u.raw_user_meta_data ->> 'full_name'), ''), 120)
    into account_name
    from auth.users u
    where u.id = member_id and not u.is_anonymous and u.email_confirmed_at is not null;
  if not found then return false; end if;

  insert into public.families (name) values ('Meu espaço') returning id into workspace_id;
  insert into public.family_members (user_id, family_id, role, display_name)
  values (member_id, workspace_id, 'admin', coalesce(account_name, 'Viajante'));
  return true;
end;
$$;

revoke all on function public.ensure_workspace() from public, anon, authenticated;
grant execute on function public.ensure_workspace() to authenticated;
revoke execute on function public.create_invite(text), public.accept_invite(text)
  from public, anon, authenticated;
revoke execute on function milhas_private.create_invite(text), milhas_private.accept_invite(text)
  from public, anon, authenticated;
