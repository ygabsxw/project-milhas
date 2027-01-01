create table public.monitor_source_state (
  owner_id uuid not null references auth.users(id) on delete cascade,
  source_key text not null check (length(source_key) between 1 and 110),
  name text not null check (length(name) between 1 and 100),
  last_run_at timestamptz not null default now(),
  last_success_at timestamptz,
  last_error text,
  duplicate_count bigint not null default 0,
  lease bigint not null default 0,
  next_run_at timestamptz not null default now(),
  etag text,
  last_modified text,
  primary key (owner_id, source_key)
);

create table public.monitor_campaign_identity (
  owner_id uuid not null references auth.users(id) on delete cascade,
  identity_key text not null,
  offer_id uuid not null references public.records(id) on delete cascade,
  primary key (owner_id, identity_key)
);

create table public.monitor_inbox (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  source_key text not null,
  source_name text not null,
  external_id text not null,
  digest text not null,
  offer_id uuid references public.records(id) on delete set null,
  status text not null check (status in ('imported', 'review', 'duplicate')),
  extraction_version integer not null default 1,
  received_at timestamptz not null,
  imported_at timestamptz not null default now(),
  unique (owner_id, source_key, external_id, digest)
);
create index monitor_inbox_offer on public.monitor_inbox (offer_id);
create index monitor_inbox_owner_recent on public.monitor_inbox (owner_id, imported_at desc);
create index monitor_inbox_digest on public.monitor_inbox (owner_id, source_key, digest);

create table public.monitor_match_queue (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  offer_id uuid not null references public.records(id) on delete cascade,
  status text not null default 'pending' check (status in ('pending', 'done', 'failed', 'skipped')),
  attempts integer not null default 0,
  next_run_at timestamptz not null default now(),
  lease uuid,
  updated_offer jsonb not null,
  created_at timestamptz not null default now(),
  finished_at timestamptz
);
create index monitor_notice_offer on public.records (owner_id, (data->>'offerId'), (data->>'createdAt') desc) where kind = 'notice';
create index monitor_match_pending on public.monitor_match_queue (next_run_at) where status = 'pending';

create table public.monitor_telegram_links (
  owner_id uuid primary key references auth.users(id) on delete cascade,
  token_hash text unique,
  token_expires_at timestamptz,
  pending_chat_id bigint,
  linked_chat_id bigint unique,
  linked_at timestamptz
);

create table public.monitor_matches (
  queue_id uuid not null references public.monitor_match_queue(id) on delete cascade,
  alert_id uuid not null,
  notice_id uuid references public.records(id) on delete set null,
  primary key (queue_id, alert_id)
);

create table public.monitor_telegram_outbox (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  notice_id uuid not null unique references public.records(id) on delete cascade,
  alert_id uuid not null references public.records(id) on delete cascade,
  linked_at timestamptz not null,
  mode text not null check (mode in ('immediate', 'digest')),
  status text not null default 'pending' check (status in ('pending', 'sent', 'failed', 'skipped')),
  attempts integer not null default 0,
  next_run_at timestamptz not null default now(),
  lease uuid,
  last_error text,
  sent_at timestamptz,
  created_at timestamptz not null default now()
);
create index monitor_telegram_pending on public.monitor_telegram_outbox (next_run_at) where status = 'pending';

alter table public.monitor_source_state enable row level security;
alter table public.monitor_campaign_identity enable row level security;
alter table public.monitor_inbox enable row level security;
alter table public.monitor_match_queue enable row level security;
alter table public.monitor_telegram_links enable row level security;
alter table public.monitor_matches enable row level security;
alter table public.monitor_telegram_outbox enable row level security;

revoke all on public.monitor_source_state, public.monitor_campaign_identity, public.monitor_inbox,
  public.monitor_match_queue, public.monitor_telegram_links, public.monitor_matches,
  public.monitor_telegram_outbox from public, anon, authenticated;
grant select, insert, update, delete on public.monitor_source_state, public.monitor_campaign_identity, public.monitor_inbox,
  public.monitor_match_queue, public.monitor_telegram_links, public.monitor_matches,
  public.monitor_telegram_outbox to service_role;

create function public.monitor_capture_offer() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.kind <> 'offer' then return new; end if;
  if tg_op = 'UPDATE' and (old.data - 'observedAt') = (new.data - 'observedAt') then
    return new;
  end if;
  -- A new version supersedes queued work even if an earlier worker holds a lease.
  update public.monitor_match_queue
    set status = 'skipped', finished_at = now()
    where offer_id = new.id and status = 'pending';
  if tg_op = 'UPDATE' or new.data->>'review' is distinct from 'true' then
    insert into public.monitor_match_queue (owner_id, offer_id, updated_offer, next_run_at)
    values (
      new.owner_id, new.id, new.data - 'observedAt',
      greatest(now(), nullif(new.data->>'startsAt', '')::timestamptz)
    );
  end if;
  return new;
end;
$$;

create trigger monitor_offer_version after insert or update of data on public.records
for each row execute function public.monitor_capture_offer();

create function public.monitor_import(
  member_id uuid, source_id text, provider_name text, provider_item text, content_digest text,
  campaign_key text, item_received_at timestamptz, payload jsonb
) returns text
language plpgsql set search_path = '' as $$
declare
  target_offer uuid;
  existing_digest_offer uuid;
  inserted_status text;
begin
  if not exists (select 1 from public.family_members where user_id = member_id and active) then
    raise exception 'inactive_member';
  end if;
  -- Serialize imports for this owner, covering canonical identity and same-content duplicates.
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('monitor:' || member_id::text, 0));

  if exists (select 1 from public.monitor_inbox i where i.owner_id = member_id
      and i.source_key = source_id and i.external_id = provider_item and i.digest = content_digest) then
    return 'duplicate';
  end if;
  select i.offer_id into existing_digest_offer from public.monitor_inbox i
    where i.owner_id = member_id and i.source_key = source_id and i.digest = content_digest
    and i.offer_id is not null
    order by i.imported_at desc limit 1;

  select i.offer_id into target_offer from public.monitor_campaign_identity i
    where i.owner_id = member_id and i.identity_key = campaign_key;

  if existing_digest_offer is not null then
    target_offer := existing_digest_offer;
    inserted_status := 'duplicate';
  elsif target_offer is null then
    insert into public.records (owner_id, kind, data)
      values (member_id, 'offer', payload) returning id into target_offer;
    inserted_status := case when payload->>'review' = 'true' then 'review' else 'imported' end;
  else
    -- Imported ambiguity must never withdraw an already-confirmed campaign.
    update public.records r set data = payload
      where r.id = target_offer and r.owner_id = member_id
      and (r.data->>'observedAt')::timestamptz <= item_received_at
      and (r.data->>'review' = 'true' or payload->>'review' is distinct from 'true')
      and (r.data->>'source' = payload->>'source' or r.data->>'review' = 'true'
        or (r.data->>'kind' <> 'announcement' and payload->>'kind' = 'announcement'))
      and (r.data - 'observedAt') is distinct from (payload - 'observedAt');
    inserted_status := case when payload->>'review' = 'true' then 'review' else 'imported' end;
  end if;

  insert into public.monitor_campaign_identity (owner_id, identity_key, offer_id)
    values (member_id, campaign_key, target_offer) on conflict do nothing;
  insert into public.monitor_inbox (owner_id, source_key, source_name, external_id, digest, received_at, offer_id, status)
    values (member_id, source_id, provider_name, provider_item, content_digest, item_received_at, target_offer, inserted_status);
  return inserted_status;
end;
$$;

create function public.monitor_claim_matches() returns setof public.monitor_match_queue
language sql set search_path = '' as $$
  with due as (
    select id from public.monitor_match_queue
    where status = 'pending' and next_run_at <= now() and attempts < 6
    order by next_run_at for update skip locked limit 12
  )
  update public.monitor_match_queue q
    set next_run_at = now() + interval '3 minutes', lease = gen_random_uuid(), attempts = q.attempts + 1
    from due where q.id = due.id returning q.*;
$$;

create function public.monitor_publish_match(
  job_id uuid, lease_id uuid, rule_id uuid, title text, summary text, delivery_at timestamptz,
  event_type text default 'match'
) returns boolean
language plpgsql set search_path = '' as $$
declare
  job public.monitor_match_queue%rowtype;
  rule_data jsonb;
  created_notice uuid;
  current_link timestamptz;
begin
  select q.* into job from public.monitor_match_queue q
    where q.id = job_id and q.lease = lease_id and q.status = 'pending' for update;
  if not found or coalesce(event_type, '') not in ('match', 'correction') or not exists (
    select 1 from public.family_members where user_id = job.owner_id and active
  ) then
    return false;
  end if;
  select r.data into rule_data from public.records r where r.id = rule_id
    and r.owner_id = job.owner_id and r.kind = 'alert';
  if not found or coalesce(rule_data->>'mode', '') not in ('immediate', 'digest') then return false; end if;
  if rule_data->>'tripId' is not null and not exists (
    select 1 from public.records t
    join public.family_members host on host.user_id = t.owner_id and host.active
    join public.family_members viewer on viewer.user_id = job.owner_id and viewer.active and viewer.family_id = host.family_id
    where t.kind = 'trip' and t.id::text = rule_data->>'tripId'
    and t.data->>'status' = 'planned' and (t.owner_id = job.owner_id or t.data->'members' ? job.owner_id::text)
  ) then return false; end if;

  if not exists (select 1 from public.records r where r.id = job.offer_id and r.kind = 'offer'
    and r.owner_id = job.owner_id and r.data - 'observedAt' = job.updated_offer
    and (
      event_type = 'correction' or (
        r.data->>'review' is distinct from 'true' and r.data->>'freshness' is distinct from 'stale'
        and nullif(r.data->>'expiresAt', '')::timestamptz > now()
        and coalesce(nullif(r.data->>'startsAt', '')::timestamptz, '-infinity') <= now()
      )
    )
  ) then return false; end if;
  if event_type = 'correction' and not exists (
    select 1 from public.records n where n.id = (
      select previous.id from public.records previous where previous.owner_id = job.owner_id
      and previous.kind = 'notice' and previous.data->>'offerId' = job.offer_id::text
      order by previous.data->>'createdAt' desc, previous.id desc limit 1
    ) and n.data->>'alertId' = rule_id::text and coalesce(n.data->>'eventType', 'match') = 'match'
  ) then return false; end if;

  insert into public.monitor_matches (queue_id, alert_id) values (job.id, rule_id) on conflict do nothing;
  if not found then return false; end if;
  -- Keep one notification per offer version per member, even when multiple rules match.
  if exists (select 1 from public.monitor_matches where queue_id = job.id and notice_id is not null) then
    return false;
  end if;
  insert into public.records (owner_id, kind, data) values (job.owner_id, 'notice', jsonb_build_object(
    'offerId', job.offer_id, 'alertId', rule_id, 'title', title, 'message', summary, 'createdAt', now(),
    'readAt', null, 'eventType', event_type
  )) returning id into created_notice;
  update public.monitor_matches set notice_id = created_notice where queue_id = job.id and alert_id = rule_id;

  if delivery_at is not null and rule_data->>'telegram' = 'true' then
    select l.linked_at into current_link from public.monitor_telegram_links l where l.owner_id = job.owner_id;
    if current_link is not null then
      insert into public.monitor_telegram_outbox (owner_id, notice_id, alert_id, linked_at, mode, next_run_at)
        values (job.owner_id, created_notice, rule_id, current_link, rule_data->>'mode', delivery_at);
    end if;
  end if;
  return true;
end;
$$;

create function public.monitor_claim_telegram() returns table (
  id uuid, owner_id uuid, lease uuid, chat_id bigint, attempts integer, mode text
)
language plpgsql set search_path = '' as $$
begin
  update public.monitor_telegram_outbox q set status = 'skipped', last_error = 'revoked'
    where q.status = 'pending' and q.next_run_at <= now() and not exists (
      select 1 from public.monitor_telegram_links l
      join public.family_members m on m.user_id = l.owner_id and m.active
      join public.records a on a.id = q.alert_id and a.owner_id = q.owner_id and a.kind = 'alert'
      where l.owner_id = q.owner_id and l.linked_at = q.linked_at and l.linked_chat_id is not null
      and a.data->>'telegram' = 'true' and a.data->>'mode' = q.mode
      and exists (
        select 1 from public.monitor_matches notified
        join public.monitor_match_queue job on job.id = notified.queue_id and job.owner_id = q.owner_id
        join public.records n on n.id = q.notice_id and n.owner_id = q.owner_id
        join public.records offer on offer.id = job.offer_id and offer.owner_id = q.owner_id
        where notified.notice_id = q.notice_id and offer.kind = 'offer'
        and offer.data - 'observedAt' = job.updated_offer
        and (
          n.data->>'eventType' = 'correction' or (
            offer.data->>'review' is distinct from 'true' and offer.data->>'freshness' is distinct from 'stale'
            and nullif(offer.data->>'expiresAt', '')::timestamptz > now()
            and coalesce(nullif(offer.data->>'startsAt', '')::timestamptz, '-infinity') <= now()
          )
        )
      )
      and (
        a.data->>'tripId' is null or exists (
          select 1 from public.records t
          join public.family_members host on host.user_id = t.owner_id and host.active
          join public.family_members viewer on viewer.user_id = q.owner_id and viewer.active and viewer.family_id = host.family_id
          where t.kind = 'trip' and t.id::text = a.data->>'tripId'
          and t.data->>'status' = 'planned' and (t.owner_id = q.owner_id or t.data->'members' ? q.owner_id::text)
        )
      )
    );
  return query with due as (
    select q.id from public.monitor_telegram_outbox q
    where q.status = 'pending' and q.next_run_at <= now() and q.attempts < 6
    order by q.next_run_at for update skip locked limit 20
  )
  update public.monitor_telegram_outbox q
    set next_run_at = now() + interval '3 minutes', lease = gen_random_uuid(), attempts = q.attempts + 1
    from due, public.monitor_telegram_links l
    where q.id = due.id and l.owner_id = q.owner_id and l.linked_at = q.linked_at
    returning q.id, q.owner_id, q.lease, l.linked_chat_id, q.attempts, q.mode;
end;
$$;

create function public.monitor_bind_telegram(token_digest text, target_chat bigint) returns boolean
language plpgsql set search_path = '' as $$
begin
  if target_chat <= 0 then return false; end if;
  update public.monitor_telegram_links l set pending_chat_id = target_chat
    where l.token_hash = token_digest and l.token_expires_at > now() and l.pending_chat_id is null
      and exists (select 1 from public.family_members where user_id = l.owner_id and active);
  return found;
end;
$$;

create function public.monitor_confirm_telegram(member_id uuid) returns boolean
language plpgsql set search_path = '' as $$
begin
  update public.monitor_telegram_links l
    set linked_at = now(), linked_chat_id = pending_chat_id, token_hash = null, token_expires_at = null, pending_chat_id = null
    where l.owner_id = member_id and l.token_expires_at > now() and l.pending_chat_id is not null
      and exists (select 1 from public.family_members where user_id = l.owner_id and active);
  return found;
exception when unique_violation then return false;
end;
$$;

create function public.monitor_housekeeping() returns void
language plpgsql set search_path = '' as $$
begin
  update public.monitor_match_queue set status = 'failed', finished_at = now()
    where status = 'pending' and attempts >= 6 and next_run_at <= now();
  update public.monitor_telegram_outbox set status = 'failed', last_error = 'retry_limit'
    where status = 'pending' and attempts >= 6 and next_run_at <= now();
  update public.monitor_telegram_links set token_hash = null, token_expires_at = null, pending_chat_id = null
    where token_expires_at <= now();
  delete from public.monitor_inbox where imported_at < now() - interval '90 days' and status <> 'review';
  delete from public.monitor_match_queue where finished_at < now() - interval '90 days';
  delete from public.monitor_telegram_outbox where status <> 'pending' and created_at < now() - interval '90 days';
end;
$$;

revoke execute on function public.monitor_capture_offer() from public, anon, authenticated;
revoke execute on function public.monitor_import(uuid, text, text, text, text, text, timestamptz, jsonb) from public, anon, authenticated;
revoke execute on function public.monitor_claim_matches() from public, anon, authenticated;
revoke execute on function public.monitor_publish_match(uuid, uuid, uuid, text, text, timestamptz, text) from public, anon, authenticated;
revoke execute on function public.monitor_claim_telegram() from public, anon, authenticated;
revoke execute on function public.monitor_bind_telegram(text, bigint) from public, anon, authenticated;
revoke execute on function public.monitor_confirm_telegram(uuid) from public, anon, authenticated;
revoke execute on function public.monitor_housekeeping() from public, anon, authenticated;

grant execute on function public.monitor_import(uuid, text, text, text, text, text, timestamptz, jsonb) to service_role;
grant execute on function public.monitor_claim_matches() to service_role;
grant execute on function public.monitor_publish_match(uuid, uuid, uuid, text, text, timestamptz, text) to service_role;
grant execute on function public.monitor_claim_telegram() to service_role;
grant execute on function public.monitor_bind_telegram(text, bigint) to service_role;
grant execute on function public.monitor_confirm_telegram(uuid) to service_role;
grant execute on function public.monitor_housekeeping() to service_role;

create function public.monitor_claim_feed(member_id uuid, source_id text, provider_name text)
returns setof public.monitor_source_state
language plpgsql set search_path = '' as $$
begin
  if not exists (select 1 from public.family_members where user_id = member_id and active) then return; end if;
  insert into public.monitor_source_state (owner_id, source_key, name)
    values (member_id, source_id, provider_name) on conflict do nothing;
  return query update public.monitor_source_state s set
    lease = s.lease + 1, next_run_at = now() + interval '5 minutes', last_run_at = now(), name = provider_name
    where s.owner_id = member_id and s.source_key = source_id and s.next_run_at <= now() returning s.*;
end;
$$;
revoke execute on function public.monitor_claim_feed(uuid, text, text) from public, anon, authenticated;
grant execute on function public.monitor_claim_feed(uuid, text, text) to service_role;

create table public.monitor_reminders (
  owner_id uuid not null references auth.users(id) on delete cascade,
  subject_id uuid not null references public.records(id) on delete cascade,
  kind text not null check (kind in ('wallet_expiry', 'credit_due')),
  due_at text not null,
  created_at timestamptz not null default now(),
  primary key (subject_id, kind, due_at)
);
alter table public.monitor_reminders enable row level security;
revoke all on public.monitor_reminders from public, anon, authenticated;
grant select, insert, delete on public.monitor_reminders to service_role;

create function public.monitor_due_reminders() returns integer
language sql set search_path = '' as $$
  with wallet_dates as (
    select w.id, w.owner_id, w.data->>'program' as program, w.data->>'expires' as due_at,
      (now() at time zone coalesce(zone.name, 'America/Sao_Paulo'))::date as today
    from public.records w join public.family_members m on m.user_id = w.owner_id and m.active
    left join lateral (
      select p.data->>'timezone' as timezone from public.records p
      where p.kind = 'profile' and p.owner_id = w.owner_id
      order by updated_at desc limit 1
    ) profile on true
    left join pg_catalog.pg_timezone_names zone on zone.name = profile.timezone
    where w.kind = 'wallet' and w.data->'points' > '0'::jsonb and coalesce(w.data->>'expires', '') <> ''
  ), candidates as (
    select w.owner_id, w.id as subject_id, 'wallet_expiry' as kind, w.due_at,
      'Pontos a vencer' as title,
      concat('Confira o saldo de ', w.program, ' com vencimento em ',
        substring(w.due_at, 9, 2), '/', substring(w.due_at, 6, 2), '/', substring(w.due_at, 1, 4), '.') as message,
      '' as offer_id,
      'wallet' as target
    from wallet_dates w
    where case when w.due_at ~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$' and pg_catalog.pg_input_is_valid(w.due_at, 'date')
      then w.due_at::date between w.today and w.today + 14 else false end
    union all
    select t.owner_id, t.id, 'credit_due',
      -- Coalesce equivalent timestamps with different UTC offsets.
      to_char(nullif(o.data->>'creditAt', '')::timestamptz at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"'),
      'Prazo do crédito de pontos',
      'A data prevista foi atingida. Confira o extrato do programa e registre o crédito.',
      o.id::text,
      'offer'
    from public.records t
    join public.family_members m on m.user_id = t.owner_id and m.active
    join public.records o on o.id = case
      when pg_catalog.pg_input_is_valid(t.data->>'offerId', 'uuid') then (t.data->>'offerId')::uuid end
      and o.kind = 'offer' and o.owner_id = t.owner_id
    where t.kind = 'tracking' and t.data->>'transferred' = 'true' and t.data->>'credited' is distinct from 'true'
      and nullif(o.data->>'creditAt', '')::timestamptz <= now()
      and nullif(o.data->>'creditAt', '')::timestamptz >= now() - interval '14 days'
  ), due as (
    select c.* from candidates c
    where not exists (
      select 1 from public.monitor_reminders r
      where (r.subject_id, r.kind, r.due_at) = (c.subject_id, c.kind, c.due_at)
    )
    order by due_at, subject_id limit 40
  ), recorded as (
    insert into public.monitor_reminders (owner_id, subject_id, kind, due_at)
    select owner_id, subject_id, kind, due_at from due
    on conflict do nothing
    returning owner_id, subject_id, kind, due_at
  ), created as (
    insert into public.records (owner_id, kind, data)
    select r.owner_id, 'notice', jsonb_build_object(
      'offerId', d.offer_id, 'alertId', '', 'title', d.title, 'message', d.message,
      'createdAt', now(), 'readAt', null, 'eventType', r.kind, 'target', d.target
    )
    from recorded r join due d using (owner_id, subject_id, kind, due_at)
    returning id
  )
  select count(*)::integer from created;
$$;
revoke execute on function public.monitor_due_reminders() from public, anon, authenticated;
grant execute on function public.monitor_due_reminders() to service_role;
