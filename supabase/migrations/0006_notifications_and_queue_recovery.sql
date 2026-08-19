-- Notificaciones por dispositivo y recuperación de candidaturas atascadas.
alter table public.application_events
  add column if not exists read_at timestamptz;

create index if not exists application_events_unread_user_idx
  on public.application_events (user_id, created_at desc)
  where read_at is null;

create policy "users mark own application events read"
  on public.application_events for update to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

create table if not exists public.push_tokens (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  expo_push_token text not null,
  platform text not null check (platform in ('ios', 'android')),
  device_name text,
  enabled boolean not null default true,
  last_seen_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, expo_push_token)
);

create index if not exists push_tokens_enabled_user_idx
  on public.push_tokens (user_id)
  where enabled = true;

alter table public.push_tokens enable row level security;

create policy "users read own push tokens"
  on public.push_tokens for select to authenticated
  using (auth.uid() = user_id);

create policy "users insert own push tokens"
  on public.push_tokens for insert to authenticated
  with check (auth.uid() = user_id);

create policy "users update own push tokens"
  on public.push_tokens for update to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

create policy "users delete own push tokens"
  on public.push_tokens for delete to authenticated
  using (auth.uid() = user_id);

-- Un worker puede reiniciarse mientras procesa una oferta. Antes de reclamar
-- trabajo nuevo, devolvemos a la cola cualquier claim abandonado durante 15 min.
create or replace function public.claim_next_easy_application(claiming_worker text)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  claimed_id uuid;
begin
  update public.applications
  set status = 'queued',
      worker_id = null,
      next_attempt_at = now(),
      error_message = 'La candidatura se recuperó después de reiniciar el procesador.',
      updated_at = now()
  where status = 'processing'
    and updated_at < now() - interval '15 minutes';

  select applications.id into claimed_id
  from public.applications
  join public.job_application_targets targets
    on targets.job_id = applications.job_id
  where applications.status = 'queued'
    and applications.next_attempt_at <= now()
    and targets.mode = 'browser'
    and targets.provider in ('greenhouse', 'lever')
  order by applications.applied_at asc
  for update of applications skip locked
  limit 1;

  if claimed_id is null then
    return null;
  end if;

  update public.applications
  set status = 'processing',
      worker_id = claiming_worker,
      attempt_count = attempt_count + 1,
      last_attempt_at = now(),
      updated_at = now()
  where id = claimed_id;

  return claimed_id;
end;
$$;

revoke all on function public.claim_next_easy_application(text) from public, anon, authenticated;
grant execute on function public.claim_next_easy_application(text) to service_role;
