import { readdirSync, readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

const migrationsPath = new URL('../../supabase/migrations/', import.meta.url)

// Neon Data API provides auth.user_id() and the authenticated and anonymous roles.
// The worker role is never usable through the Data API.
export const neonIdentitySql = `
create role avoa_worker nologin;
grant avoa_worker to current_user;
create schema avoa_identity;
revoke all on schema avoa_identity from public;
grant usage on schema avoa_identity to authenticated;
grant usage on schema public to authenticated, avoa_worker;
-- Resolve only the current request's verified subject without exposing the auth schema.
create function avoa_identity.uid() returns uuid language sql stable security definer set search_path = '' as $$
  select nullif(auth.user_id()::text, '')::uuid
$$;
revoke execute on function avoa_identity.uid() from public;
grant execute on function avoa_identity.uid() to authenticated;
`

export function neonMigration(sql: string) {
  return sql
    .replaceAll('auth.uid()', 'avoa_identity.uid()')
    .replaceAll('auth.users', 'neon_auth."user"')
    .replace(/\banon\b/g, 'anonymous')
    .replace(/\bservice_role\b/g, 'avoa_worker')
    .replaceAll("u.raw_user_meta_data ->> 'full_name'", 'u.name')
    .replaceAll(
      'not u.is_anonymous and u.email_confirmed_at is not null',
      'u."emailVerified" and not coalesce(u.banned, false)',
    )
    .replace(
      'u.email_confirmed_at is not null and not u.is_anonymous',
      `u."emailVerified" and exists (
        select 1 from neon_auth.account a where a."userId" = u.id and a."providerId" = 'google'
      )`,
    )
}

export function readNeonMigrations() {
  return readdirSync(migrationsPath)
    .filter((name) => /^\d+_.*\.sql$/.test(name))
    .sort()
    .map((name) => neonMigration(readFileSync(new URL(name, migrationsPath), 'utf8')))
}

export const neonWorkerSql = `
create function public.avoa_session() returns table (user_id uuid, active boolean, admin boolean)
language sql stable set search_path = '' as $$
  select avoa_identity.uid(), public.is_active_member(), public.is_family_admin()
  where avoa_identity.uid() is not null
$$;
revoke all on function public.avoa_session() from public, anonymous, authenticated;
grant execute on function public.avoa_session() to authenticated;

create policy worker_reads_members on public.family_members for select
  to avoa_worker using (true);
create policy worker_reads_records on public.records for select
  to avoa_worker using (true);
create policy worker_edits_sources on public.monitor_source_state
  to avoa_worker using (true) with check (true);
create policy worker_edits_matches on public.monitor_match_queue
  to avoa_worker using (true) with check (true);
create policy worker_edits_links on public.monitor_telegram_links
  to avoa_worker using (true) with check (true);
create policy worker_edits_outbox on public.monitor_telegram_outbox
  to avoa_worker using (true) with check (true);
${readFileSync(new URL('./monitor-policies.sql', import.meta.url), 'utf8')}
`

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const version = process.argv[2]
  let statements = [neonIdentitySql, ...readNeonMigrations(), neonWorkerSql]
  if (version) {
    if (!/^\d+$/.test(version)) throw new Error('Informe a versão numérica da migração.')
    const file = readdirSync(migrationsPath).find(
      (name) => name.startsWith(version + '_') && name.endsWith('.sql'),
    )
    if (!file) throw new Error('Migração não encontrada.')
    statements = [neonMigration(readFileSync(new URL(file, migrationsPath), 'utf8'))]
  }
  console.log(['begin;', ...statements, 'commit;'].join('\n\n'))
}
