create schema milhas_private;
revoke all on schema milhas_private from public, anon, authenticated, service_role;
grant usage on schema milhas_private to authenticated;

create table public.families (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(btrim(name)) between 1 and 120),
  created_at timestamptz not null default now()
);

create table public.family_members (
  user_id uuid primary key references auth.users(id) on delete cascade,
  family_id uuid not null references public.families(id) on delete cascade,
  role text not null check (role in ('admin', 'member')),
  display_name text not null check (char_length(btrim(display_name)) between 1 and 120),
  active boolean not null default true,
  joined_at timestamptz not null default now()
);
create index family_members_family_active on public.family_members(family_id) where active;

create table milhas_private.invites (
  family_id uuid not null references public.families(id) on delete cascade,
  email text not null,
  token_hash bytea not null unique,
  created_by uuid not null references auth.users(id) on delete cascade,
  expires_at timestamptz not null,
  used_at timestamptz,
  primary key (family_id, email)
);

create table public.records (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  kind text not null check (kind in ('profile', 'wallet', 'offer', 'alert', 'trip', 'pick', 'note', 'notice', 'tracking', 'search')),
  data jsonb not null check (jsonb_typeof(data) = 'object' and octet_length(data::text) <= 48000),
  trip_id uuid references public.records(id) on delete cascade,
  updated_at timestamptz not null default now(),
  check ((kind in ('pick', 'note')) = (trip_id is not null))
);
create index records_owner_kind on public.records(owner_id, kind);
create index records_trip on public.records(trip_id) where trip_id is not null;

create table public.offer_versions (
  record_id uuid not null references public.records(id) on delete cascade,
  version integer not null,
  captured_at timestamptz not null default now(),
  data jsonb not null,
  primary key (record_id, version)
);

alter table public.families enable row level security;
alter table public.family_members enable row level security;
alter table milhas_private.invites enable row level security;
alter table public.records enable row level security;
alter table public.offer_versions enable row level security;

revoke all on public.families, public.family_members, public.records, public.offer_versions
  from public, anon, authenticated, service_role;
revoke all on milhas_private.invites from public, anon, authenticated, service_role;
grant select on public.family_members to authenticated, service_role;
grant select, delete on public.records to authenticated;
grant insert (id, kind, data, trip_id), update (data) on public.records to authenticated;
grant select, insert, update, delete on public.records to service_role;
grant select on public.offer_versions to authenticated;

create function milhas_private.current_family()
returns uuid language sql stable security definer set search_path = '' as $$
  select m.family_id
    from public.family_members m
   where m.user_id = (select auth.uid()) and m.active;
$$;

create function milhas_private.my_admin_status()
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.family_members m
    where m.user_id = (select auth.uid()) and m.active and m.role = 'admin'
  );
$$;

create function public.is_active_member()
returns boolean language sql stable set search_path = '' as $$
  select milhas_private.current_family() is not null;
$$;

create function public.is_family_admin()
returns boolean language sql stable set search_path = '' as $$
  select milhas_private.my_admin_status();
$$;

create function milhas_private.can_read_trip(trip uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1
    from public.records r
    join public.family_members owner on owner.user_id = r.owner_id
    where r.kind = 'trip' and r.id = trip and owner.active
      and owner.family_id = (select milhas_private.current_family())
      and (
        r.owner_id = (select auth.uid())
        or (r.data -> 'members') ? (select auth.uid())::text
      )
  );
$$;

create policy read_family_roster on public.family_members
  for select to authenticated using (
    active and family_id = (select milhas_private.current_family())
  );

create policy read_scoped_records on public.records
  for select to authenticated using (
    (select public.is_active_member()) and (
      (owner_id = (select auth.uid()) and trip_id is null)
      or (kind = 'trip' and milhas_private.can_read_trip(id))
      or (trip_id is not null and milhas_private.can_read_trip(trip_id))
    )
  );

create policy create_owned_records on public.records
  for insert to authenticated with check (
    (select public.is_active_member())
    and owner_id = (select auth.uid())
    and kind <> 'notice'
    and (trip_id is null or milhas_private.can_read_trip(trip_id))
  );

create policy update_owned_records on public.records
  for update to authenticated using (
    (select public.is_active_member())
    and owner_id = (select auth.uid()) and kind <> 'notice'
    and (trip_id is null or milhas_private.can_read_trip(trip_id))
  ) with check (
    (select public.is_active_member())
    and owner_id = (select auth.uid()) and kind <> 'notice'
    and (trip_id is null or milhas_private.can_read_trip(trip_id))
  );

create policy delete_owned_records on public.records
  for delete to authenticated using (
    (select public.is_active_member())
    and owner_id = (select auth.uid())
    and (trip_id is null or milhas_private.can_read_trip(trip_id))
  );

create policy read_owned_offer_history on public.offer_versions
  for select to authenticated using (
    (select public.is_active_member()) and exists (
      select 1 from public.records r where r.id = record_id and r.kind = 'offer'
      and r.owner_id = (select auth.uid())
    )
  );

create function milhas_private.create_invite(invited_email text)
returns text language plpgsql security definer set search_path = '' as $$
declare
  email_to_invite text := lower(btrim(invited_email));
  family uuid := milhas_private.current_family();
  invite_token text;
begin
  if not milhas_private.my_admin_status() then
    raise exception 'Apenas administradores podem criar convites.' using errcode = '42501';
  end if;
  if email_to_invite is null or length(email_to_invite) > 254
    or email_to_invite !~ '^[^@[:space:]]+@[^@[:space:]]+[.][^@[:space:]]+$' then
    raise exception 'Informe um e-mail válido.' using errcode = '22023';
  end if;
  invite_token := replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', '');

  insert into milhas_private.invites (family_id, email, token_hash, created_by, expires_at)
  values (family, email_to_invite, sha256(convert_to(invite_token, 'UTF8')), auth.uid(), now() + interval '7 days')
  on conflict (family_id, email) do update set
    token_hash = excluded.token_hash, created_by = excluded.created_by,
    expires_at = excluded.expires_at, used_at = null;
  return invite_token;
end;
$$;

create function milhas_private.accept_invite(invite_token text)
returns boolean language plpgsql security definer set search_path = '' as $$
declare
  invite milhas_private.invites%rowtype;
  member_id uuid := auth.uid();
  account_email text;
  account_name text;
begin
  if member_id is null or invite_token is null or invite_token !~ '^[a-f0-9]{64}$' then
    return false;
  end if;
  select lower(u.email), left(nullif(btrim(u.raw_user_meta_data ->> 'full_name'), ''), 120)
  into account_email, account_name
  from auth.users u
  where u.id = member_id and u.email_confirmed_at is not null and not u.is_anonymous;
  if account_email is null then return false; end if;

  select * into invite from milhas_private.invites i
  where i.token_hash = sha256(convert_to(invite_token, 'UTF8'))
    and i.email = account_email and i.used_at is null and i.expires_at > now()
    and exists (
      select 1 from public.family_members creator where creator.user_id = i.created_by
        and creator.family_id = i.family_id and creator.active and creator.role = 'admin'
    )
  for update;
  if not found then return false; end if;

  insert into public.family_members (user_id, family_id, role, display_name)
  values (member_id, invite.family_id, 'member', coalesce(account_name, 'Familiar'))
  on conflict (user_id) do update set active = true
  where family_members.family_id = excluded.family_id;
  if not found then return false; end if;

  update milhas_private.invites i set used_at = now()
   where i.family_id = invite.family_id and i.email = invite.email;
  return true;
end;
$$;

create function milhas_private.revoke_member(member_id uuid)
returns boolean language plpgsql security definer set search_path = '' as $$
declare
  family uuid := milhas_private.current_family();
begin
  if not milhas_private.my_admin_status() then
    raise exception 'Apenas administradores podem revogar acesso.' using errcode = '42501';
  end if;
  -- A ordem de bloqueio é a mesma usada na aceitação de convites.
  update milhas_private.invites i set used_at = now()
  where i.family_id = family and i.used_at is null
    and i.email = (select lower(u.email) from auth.users u where u.id = member_id)
    and exists (
      select 1 from public.family_members m
      where m.user_id = member_id and m.family_id = family and m.role = 'member'
    );

  update public.family_members
  set active = false
  where user_id = member_id and family_id = family and role = 'member' and active;
  return found;
end;
$$;

create function milhas_private.mark_notice_read(notice_id uuid)
returns boolean language plpgsql security definer set search_path = '' as $$
begin
  if milhas_private.current_family() is null then return false; end if;
  update public.records
     set data = jsonb_set(data, '{readAt}', to_jsonb(now()))
   where id = notice_id and kind = 'notice' and owner_id = (select auth.uid())
     and coalesce(data ->> 'readAt', '') = '';
  return found or exists (
    select 1 from public.records
    where id = notice_id and kind = 'notice' and owner_id = (select auth.uid())
  );
end;
$$;

create function public.create_invite(invited_email text)
returns text language sql set search_path = '' as $$
  select milhas_private.create_invite(invited_email);
$$;

create function public.accept_invite(invite_token text)
returns boolean language sql set search_path = '' as $$
  select milhas_private.accept_invite(invite_token);
$$;

create function public.revoke_member(member_id uuid)
returns boolean language sql set search_path = '' as $$
  select milhas_private.revoke_member(member_id);
$$;

create function public.mark_notice_read(notice_id uuid)
returns boolean language sql set search_path = '' as $$
  select milhas_private.mark_notice_read(notice_id);
$$;

create function milhas_private.valid_counter(value jsonb)
returns boolean language sql immutable set search_path = '' as $$
  select case
    when value is null or value = 'null' then true
    when jsonb_typeof(value) = 'number' and value::text ~ '^[0-9]{1,16}$'
      then value::text::numeric <= 9007199254740991
    else false
  end;
$$;

create function milhas_private.fields_have_type(payload jsonb, fields text[], json_type text)
returns boolean language sql immutable set search_path = '' as $$
  select coalesce(bool_and(
    payload -> field is null or payload -> field = 'null' or jsonb_typeof(payload -> field) = json_type
  ), true)
  from unnest(fields) as field;
$$;

create function milhas_private.string_array(value jsonb)
returns boolean language sql immutable set search_path = '' as $$
  select case when jsonb_typeof(value) = 'array' then not exists (
    select 1 from jsonb_array_elements(value) as entry where jsonb_typeof(entry) <> 'string'
  ) else false end;
$$;

create function milhas_private.check_record()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  item text;
  members jsonb;
  family uuid;
  tier jsonb;
begin
  if tg_op = 'UPDATE' and (new.kind, new.owner_id, new.trip_id, new.id)
    is distinct from (old.kind, old.owner_id, old.trip_id, old.id) then
    raise exception 'Identidade e escopo do registro são imutáveis.' using errcode = '22023';
  end if;
  if jsonb_typeof(new.data) is distinct from 'object' or octet_length(new.data::text) > 48000 then
    raise exception 'O registro deve ser um objeto de até 48 kB.' using errcode = '22023';
  end if;

  if new.kind in ('trip', 'alert') and (
    jsonb_typeof(new.data -> 'name') is distinct from 'string'
    or length(btrim(new.data ->> 'name')) not between 1 and 120
  ) then
    raise exception 'Informe um nome de até 120 caracteres.' using errcode = '22023';
  end if;
  if new.kind in ('wallet', 'offer', 'pick', 'trip', 'tracking', 'search') then
    foreach item in array array['price','fees','points','extras','valuation','cost','seats','bonusBps','ratioIn','ratioOut','min','multiple','cap','duration','stops','bags','adults','children','infants','validMonths']
      || array['budget','passengers','expected','flex','usedBonus']
    loop
      if not milhas_private.valid_counter(new.data -> item) then
        raise exception 'O valor de % deve ser um inteiro não negativo.', item using errcode = '22023';
      end if;
    end loop;
  end if;
  if new.kind = 'wallet' and (
    jsonb_typeof(new.data -> 'program') is distinct from 'string'
    or length(btrim(new.data ->> 'program')) not between 1 and 120
    or jsonb_typeof(new.data -> 'points') is distinct from 'number'
  ) then
    raise exception 'Informe o programa e o saldo em pontos.' using errcode = '22023';
  end if;
  if new.kind in ('offer', 'pick', 'notice') and (
    jsonb_typeof(new.data -> 'title') is distinct from 'string'
    or length(btrim(new.data ->> 'title')) not between 1 and 240
  ) then
    raise exception 'Informe um título de até 240 caracteres.' using errcode = '22023';
  end if;
  if new.kind = 'pick' and not milhas_private.fields_have_type(new.data, array['details','offerId','program'], 'string') then
    raise exception 'Confira o resumo da alternativa.' using errcode = '22023';
  end if;
  if new.kind = 'offer' then
    if jsonb_typeof(new.data -> 'source') is distinct from 'string'
      or length(btrim(new.data ->> 'source')) not between 1 and 180
      or jsonb_typeof(new.data -> 'observedAt') is distinct from 'string'
      or nullif(new.data ->> 'observedAt', '') is null
      or coalesce(new.data ->> 'category', '') not in ('flight','transfer','purchase','club','shopping','redemption','balance','partner')
      or coalesce(new.data ->> 'kind', '') not in ('announcement','quote','coupon','editorial','alert')
      or coalesce(new.data ->> 'freshness', '') not in ('manual','cached','announced','live_observed','stale') then
      raise exception 'Identifique a fonte, o tipo e a data da observação.' using errcode = '22023';
    end if;
    if not milhas_private.fields_have_type(new.data,
      array['url','details','origin','destination','region','depart','back','airline','seller','cabin',
        'departureTime','arrivalTime','unit','currency','program','partner','code'], 'string')
      or not milhas_private.fields_have_type(new.data,
        array['complete','feesIncluded','requiresRegistration','review'], 'boolean') then
      raise exception 'Confira o formato dos campos da oferta.' using errcode = '22023';
    end if;
    foreach item in array array['segments','excluded'] loop
      if nullif(new.data -> item, 'null') is not null and not milhas_private.string_array(new.data -> item) then
        raise exception 'O campo % deve ser uma lista de textos.', item using errcode = '22023';
      end if;
    end loop;
    if nullif(new.data -> 'tiers', 'null') is not null then
      if jsonb_typeof(new.data -> 'tiers') <> 'array' then
        raise exception 'Envie as faixas de bônus em uma lista.' using errcode = '22023';
      end if;
      for tier in select value from jsonb_array_elements(new.data -> 'tiers') loop
        if jsonb_typeof(tier) <> 'object' or jsonb_typeof(tier -> 'bonusBps') is distinct from 'number'
          or not milhas_private.valid_counter(tier -> 'bonusBps')
          or not milhas_private.fields_have_type(tier, array['club','level','bank'], 'string') then
          raise exception 'Informe o bônus e os requisitos de cada faixa.' using errcode = '22023';
        end if;
      end loop;
    end if;
    if nullif(new.data -> 'fx', 'null') is not null and (
      jsonb_typeof(new.data -> 'fx') <> 'object'
      or jsonb_typeof(new.data -> 'fx' -> 'rateMicros') is distinct from 'number'
      or not milhas_private.valid_counter(new.data -> 'fx' -> 'rateMicros')
      or jsonb_typeof(new.data -> 'fx' -> 'source') is distinct from 'string'
      or jsonb_typeof(new.data -> 'fx' -> 'at') is distinct from 'string'
    ) then
      raise exception 'Informe taxa, fonte e data da conversão cambial.' using errcode = '22023';
    end if;
    if nullif(new.data ->> 'url', '') is not null and (
      (new.data ->> 'url') !~ '^https://[^/[:space:]@?#\\]+([/?#][^[:space:]\\]*)?$'
      or length(new.data ->> 'url') > 2048
    ) then
      raise exception 'Informe um endereço HTTPS válido.' using errcode = '22023';
    end if;
    foreach item in array array['observedAt','startsAt','expiresAt','creditAt'] loop
      if nullif(new.data ->> item, '') is not null then
        if (new.data ->> item) !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}([T ][0-9]{2}:[0-9]{2}(:[0-9]{2}([.][0-9]{1,6})?)?(Z|[+-][0-9]{2}:[0-9]{2})?)?$' then
          raise exception 'A data % deve estar no formato ISO 8601.', item using errcode = '22023';
        end if;
        perform (new.data ->> item)::timestamptz;
      end if;
    end loop;
  end if;
  if new.kind = 'alert' then
    if coalesce(new.data ->> 'mode', '') not in ('immediate','digest','off')
      or jsonb_typeof(new.data -> 'telegram') is distinct from 'boolean' then
      raise exception 'Selecione a frequência e o canal do alerta.' using errcode = '22023';
    end if;
    if not milhas_private.fields_have_type(new.data,
      array['category','origin','destination','region','program','partner','from','to','tripId'], 'string') then
      raise exception 'Confira o formato dos filtros do alerta.' using errcode = '22023';
    end if;
    foreach item in array array['maxPrice','maxPoints','minBonusBps','minSeats','maxPerThousand','quietFrom','quietTo'] loop
      if not milhas_private.valid_counter(new.data -> item) then
        raise exception 'O limite de % deve ser um inteiro não negativo.', item using errcode = '22023';
      end if;
    end loop;
  end if;
  if new.kind = 'note' and (
    jsonb_typeof(new.data -> 'text') is distinct from 'string'
    or length(btrim(new.data ->> 'text')) not between 1 and 4000
  ) then
    raise exception 'A nota deve conter até 4000 caracteres.' using errcode = '22023';
  end if;
  if new.kind = 'trip' then
    if coalesce(new.data ->> 'status', '') not in ('planned','booked','done','cancelled') then
      raise exception 'Selecione o estado da viagem.' using errcode = '22023';
    end if;
    if not milhas_private.fields_have_type(new.data, array['origin','destination','from','to','cabin','notes'], 'string') then
      raise exception 'Confira o formato dos campos da viagem.' using errcode = '22023';
    end if;
    members := coalesce(nullif(new.data -> 'members', 'null'), '[]');
    if jsonb_typeof(members) <> 'array' then
      raise exception 'Os familiares da viagem devem formar uma lista.' using errcode = '22023';
    end if;
    if jsonb_array_length(members) > 50 then
      raise exception 'Selecione até 50 familiares para compartilhar a viagem.' using errcode = '22023';
    end if;
    if tg_op = 'INSERT' or (new.data -> 'members') is distinct from (old.data -> 'members') then
      select m.family_id into family from public.family_members m where m.user_id = new.owner_id and m.active;
      if family is null or exists (
        select 1 from jsonb_array_elements_text(members) invited(member_id)
        where not exists (
          select 1 from public.family_members m
          where m.user_id::text = invited.member_id and m.family_id = family and m.active
        )
      ) then
        raise exception 'A viagem permite compartilhamento apenas com familiares ativos.' using errcode = '42501';
      end if;
    end if;
  end if;
  if new.kind = 'profile' then
    if not milhas_private.fields_have_type(new.data, array['name','timezone','preferences'], 'string') then
      raise exception 'Confira o formato dos campos do perfil.' using errcode = '22023';
    end if;
    foreach item in array array['airports','clubs','levels','banks','programs'] loop
      if not milhas_private.string_array(new.data -> item) then
        raise exception 'O campo % deve ser uma lista de textos.', item using errcode = '22023';
      end if;
    end loop;
  end if;
  if new.kind = 'search' and (
    not milhas_private.string_array(new.data -> 'origins')
    or not milhas_private.string_array(new.data -> 'destinations')
    or jsonb_typeof(new.data -> 'depart') is distinct from 'string'
    or not milhas_private.fields_have_type(new.data, array['back'], 'string')
    or coalesce(new.data ->> 'cabin', '') not in ('economy','premium','business','first')
    or jsonb_typeof(new.data -> 'adults') is distinct from 'number'
    or jsonb_typeof(new.data -> 'children') is distinct from 'number'
    or jsonb_typeof(new.data -> 'infants') is distinct from 'number'
    or jsonb_typeof(new.data -> 'flex') is distinct from 'number'
  ) then
    raise exception 'Confira aeroportos, datas e passageiros da busca.' using errcode = '22023';
  end if;
  if new.kind = 'tracking' and (
    jsonb_typeof(new.data -> 'offerId') is distinct from 'string'
    or not milhas_private.fields_have_type(new.data, array['saved','registered','transferred','credited'], 'boolean')
  ) then
    raise exception 'Identifique a oferta e o estado do acompanhamento.' using errcode = '22023';
  end if;
  if new.trip_id is not null and not exists (
    select 1 from public.records trip
    join public.family_members host on host.user_id = trip.owner_id and host.active
    join public.family_members contributor on contributor.user_id = new.owner_id and contributor.active
      and contributor.family_id = host.family_id
    where trip.id = new.trip_id and trip.kind = 'trip'
      and (trip.owner_id = new.owner_id or (trip.data -> 'members') ? new.owner_id::text)
  ) then
    raise exception 'A viagem está indisponível para o titular.' using errcode = '42501';
  end if;
  new.updated_at := now();
  return new;
end;
$$;

create function milhas_private.capture_offer_version()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'UPDATE' and old.data = new.data then
    return new;
  end if;
  insert into public.offer_versions(record_id, version, data)
  values (new.id, (
    select coalesce(max(v.version), 0) + 1 from public.offer_versions v where v.record_id = new.id
  ), new.data);
  return new;
end;
$$;

create trigger records_check before insert or update on public.records
  for each row execute function milhas_private.check_record();
create trigger records_offer_version after insert or update of data on public.records
  for each row when (new.kind = 'offer') execute function milhas_private.capture_offer_version();

revoke all on all functions in schema milhas_private from public, anon, authenticated, service_role;
revoke all on function public.is_active_member(), public.is_family_admin(), public.create_invite(text),
  public.accept_invite(text), public.revoke_member(uuid), public.mark_notice_read(uuid)
  from public, anon, authenticated, service_role;
grant execute on function public.is_active_member(), public.is_family_admin(), public.create_invite(text),
  public.accept_invite(text), public.revoke_member(uuid), public.mark_notice_read(uuid)
  to authenticated;
grant execute on function milhas_private.current_family(), milhas_private.my_admin_status(),
  milhas_private.can_read_trip(uuid), milhas_private.create_invite(text), milhas_private.accept_invite(text),
  milhas_private.revoke_member(uuid), milhas_private.mark_notice_read(uuid) to authenticated;
