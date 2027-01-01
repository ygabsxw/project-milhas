-- The Neon worker uses a NOBYPASSRLS role. The monitor RPCs run as that role.
create policy worker_inserts_offers_and_notices on public.records for insert
  to avoa_worker with check (kind in ('offer', 'notice'));
create policy worker_updates_offers on public.records for update
  to avoa_worker using (kind = 'offer') with check (kind = 'offer');

create policy worker_reads_campaign_identity on public.monitor_campaign_identity for select
  to avoa_worker using (true);
create policy worker_inserts_campaign_identity on public.monitor_campaign_identity for insert
  to avoa_worker with check (true);
create policy worker_reads_inbox on public.monitor_inbox for select
  to avoa_worker using (true);
create policy worker_inserts_inbox on public.monitor_inbox for insert
  to avoa_worker with check (true);
create policy worker_expires_inbox on public.monitor_inbox for delete
  to avoa_worker using (imported_at < now() - interval '90 days' and status <> 'review');

create policy worker_reads_matches on public.monitor_matches for select
  to avoa_worker using (true);
create policy worker_inserts_matches on public.monitor_matches for insert
  to avoa_worker with check (true);
create policy worker_updates_matches on public.monitor_matches for update
  to avoa_worker using (true) with check (true);
create policy worker_reads_reminders on public.monitor_reminders for select
  to avoa_worker using (true);
create policy worker_inserts_reminders on public.monitor_reminders for insert
  to avoa_worker with check (true);
