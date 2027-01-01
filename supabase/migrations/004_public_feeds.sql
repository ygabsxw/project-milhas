-- Pausa operacional de feeds já autorizados, mantendo o intervalo mínimo.
alter table public.monitor_source_state add column paused boolean not null default false;

create or replace function public.monitor_claim_feed(member_id uuid, source_id text, provider_name text)
returns setof public.monitor_source_state
language plpgsql set search_path = '' as $$
begin
  if not exists (select 1 from public.family_members where user_id = member_id and active) then return; end if;
  insert into public.monitor_source_state (owner_id, source_key, name)
    values (member_id, source_id, provider_name) on conflict do nothing;
  return query update public.monitor_source_state s set
    lease = s.lease + 1, next_run_at = now() + interval '5 minutes', last_run_at = now(), name = provider_name
    where s.owner_id = member_id and s.source_key = source_id and not s.paused and s.next_run_at <= now()
    returning s.*;
end;
$$;

-- Somente o worker usa a lista de distribuição explicitamente autorizada no servidor.
create function public.public_feed_recipients(source_owner uuid, recipients uuid[])
returns table(user_id uuid) language sql stable set search_path = '' as $$
  select m.user_id
    from public.family_members m
    join public.family_members a on a.family_id = m.family_id
   where a.user_id = source_owner and a.active and a.role = 'admin'
     and m.active and m.user_id <> a.user_id and m.user_id = any(recipients);
$$;
revoke execute on function public.public_feed_recipients(uuid, uuid[]) from public, anon, authenticated;
grant execute on function public.public_feed_recipients(uuid, uuid[]) to service_role;
