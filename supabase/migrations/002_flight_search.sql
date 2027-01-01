create table milhas_private.flight_search_usage (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users(id) on delete set null,
  purpose text not null check (purpose in ('interactive', 'planning')),
  created_at timestamptz not null default clock_timestamp(),
  outcome text check (outcome in ('ok', 'partial', 'empty', 'temporary_error', 'not_configured', 'quota_exhausted'))
);

create index flight_search_usage_time on milhas_private.flight_search_usage(created_at desc);
create index flight_search_usage_by_member on milhas_private.flight_search_usage(user_id, created_at desc);

create table milhas_private.flight_search_leases (
  user_id uuid not null references auth.users(id) on delete cascade,
  query_hash text not null check (query_hash ~ '^[a-f0-9]{64}$'),
  reservation_id uuid not null references milhas_private.flight_search_usage(id) on delete cascade,
  expires_at timestamptz not null,
  result jsonb,
  primary key (user_id, query_hash)
);

alter table milhas_private.flight_search_usage enable row level security;
alter table milhas_private.flight_search_leases enable row level security;
revoke all on milhas_private.flight_search_usage, milhas_private.flight_search_leases
  from public, anon, authenticated, service_role;

create function public.claim_flight_search(
  p_user uuid, p_query_hash text, p_purpose text, p_period_start timestamptz,
  p_period_end timestamptz, p_monthly_cap int, p_use_cache boolean
) returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  requested_at timestamptz;
  usage_id uuid;
  existing milhas_private.flight_search_leases%rowtype;
  hour_count integer;
  hour_first timestamptz;
  minute_count integer;
  minute_first timestamptz;
  monthly_used integer;
  planning_used integer;
begin
  if p_user is null or p_query_hash is null or p_query_hash !~ '^[a-f0-9]{64}$'
    or p_purpose is null or p_purpose not in ('interactive', 'planning')
    or p_monthly_cap is null or p_monthly_cap < 1 or p_monthly_cap > 250
    or p_period_start is null or p_period_end is null
    or p_period_end - p_period_start not between interval '28 days' and interval '31 days' then
    return jsonb_build_object('status', 'not_configured');
  end if;

  -- A reserva, o limite global e o limite individual usam a mesma transação.
  perform pg_advisory_xact_lock(794308, 2);
  requested_at := clock_timestamp();
  if not exists (select 1 from public.family_members m where m.user_id = p_user and m.active) then
    return jsonb_build_object('status', 'access_denied');
  end if;
  if requested_at < p_period_start or requested_at >= p_period_end then
    return jsonb_build_object('status', 'not_configured');
  end if;

  delete from milhas_private.flight_search_leases where expires_at <= requested_at;
  delete from milhas_private.flight_search_usage where created_at < requested_at - interval '65 days';
  select * into existing from milhas_private.flight_search_leases
    where user_id = p_user and query_hash = p_query_hash;
  if found then
    if existing.result is null then
      return jsonb_build_object('status', 'in_progress', 'retryAt', existing.expires_at);
    end if;
    if p_use_cache then
      return jsonb_build_object('status', 'cached', 'result', existing.result);
    end if;
    delete from milhas_private.flight_search_leases where user_id = p_user and query_hash = p_query_hash;
  end if;

  -- Evita iniciar consultas cujo processamento pode atravessar a renovação.
  if p_period_end - requested_at < interval '30 seconds' then
    return jsonb_build_object('status', 'quota_exhausted', 'retryAt', p_period_end);
  end if;

  select count(*), min(created_at) into minute_count, minute_first
  from milhas_private.flight_search_usage where user_id = p_user and created_at > requested_at - interval '1 minute';
  select count(*), min(created_at) into hour_count, hour_first
  from milhas_private.flight_search_usage where created_at > requested_at - interval '1 hour';
  if minute_count >= 3 or hour_count >= 45 then
    return jsonb_build_object('status', 'rate_limited', 'retryAt',
      greatest(case when minute_count >= 3 then minute_first + interval '1 minute' end,
               case when hour_count >= 45 then hour_first + interval '1 hour' end));
  end if;

  select count(*), count(*) filter (where purpose = 'planning') into monthly_used, planning_used
  from milhas_private.flight_search_usage
  where created_at >= p_period_start and created_at < p_period_end;
  if monthly_used >= p_monthly_cap
    or p_purpose = 'planning' and (
      planning_used >= greatest(1, floor(p_monthly_cap * 0.25))
      or p_monthly_cap >= 5 and monthly_used >= floor(p_monthly_cap * 0.8)
    ) then
    return jsonb_build_object('status', 'quota_exhausted', 'retryAt', p_period_end);
  end if;

  insert into milhas_private.flight_search_usage(user_id, purpose, created_at)
    values (p_user, p_purpose, requested_at) returning id into usage_id;
  insert into milhas_private.flight_search_leases(user_id, query_hash, reservation_id, expires_at)
    values (p_user, p_query_hash, usage_id, requested_at + interval '30 seconds');
  return jsonb_build_object('status', 'reserved', 'id', usage_id);
end;
$$;

create function public.finish_flight_search(
  p_user uuid, p_query_hash text, p_id uuid, p_outcome text, p_cache_seconds integer, p_result jsonb
) returns void
language plpgsql security definer set search_path = ''
as $$
begin
  update milhas_private.flight_search_usage set outcome = p_outcome
    where id = p_id and user_id = p_user and outcome is null;

  if p_cache_seconds between 1 and 900 and p_outcome in ('ok', 'partial', 'empty')
      and p_result is not null and pg_column_size(p_result) <= 600000 then
    update milhas_private.flight_search_leases set
      result = p_result, expires_at = clock_timestamp() + make_interval(secs => p_cache_seconds)
      where reservation_id = p_id and user_id = p_user and query_hash = p_query_hash
        and result is null and expires_at > clock_timestamp();
  else
    delete from milhas_private.flight_search_leases
      where reservation_id = p_id and user_id = p_user and query_hash = p_query_hash and result is null;
  end if;
end;
$$;

create function public.flight_search_budget(p_period_start timestamptz, p_period_end timestamptz)
returns jsonb language sql stable security definer set search_path = ''
as $$
  select jsonb_build_object(
    'monthlyUsed', count(*),
    'planningUsed', count(*) filter (where purpose = 'planning'),
    'lastAttemptAt', max(created_at)
  )
  from milhas_private.flight_search_usage
  where created_at >= p_period_start and created_at < p_period_end;
$$;

revoke all on function public.claim_flight_search(uuid, text, text, timestamptz, timestamptz, integer, boolean),
  public.finish_flight_search(uuid, text, uuid, text, integer, jsonb),
  public.flight_search_budget(timestamptz, timestamptz) from public, anon, authenticated, service_role;
grant execute on function public.claim_flight_search(uuid, text, text, timestamptz, timestamptz, integer, boolean),
  public.finish_flight_search(uuid, text, uuid, text, integer, jsonb),
  public.flight_search_budget(timestamptz, timestamptz) to service_role;
