-- Easy Apply: cola segura para formularios ATS procesados por un worker externo.
alter table public.job_application_targets
  drop constraint if exists job_application_targets_mode_check;

alter table public.job_application_targets
  add constraint job_application_targets_mode_check
  check (mode in ('email', 'infojobs', 'browser', 'external'));

alter table public.job_application_targets
  add column if not exists provider text,
  add column if not exists updated_at timestamptz not null default now();

alter table public.profiles
  add column if not exists linkedin_url text,
  add column if not exists portfolio_url text;

alter table public.applications
  drop constraint if exists applications_status_check;

alter table public.applications
  add constraint applications_status_check
  check (status in ('queued', 'processing', 'sent', 'action_required', 'viewed', 'interview', 'rejected', 'failed'));

alter table public.applications
  add column if not exists attempt_count integer not null default 0,
  add column if not exists worker_id text,
  add column if not exists last_attempt_at timestamptz,
  add column if not exists next_attempt_at timestamptz not null default now(),
  add column if not exists required_fields jsonb not null default '[]',
  add column if not exists action_url text,
  add column if not exists confirmation_url text,
  add column if not exists receipt_path text;

create table if not exists public.application_events (
  id uuid primary key default gen_random_uuid(),
  application_id uuid not null references public.applications(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  event_type text not null,
  message text not null default '',
  metadata jsonb not null default '{}',
  created_at timestamptz not null default now()
);

create index if not exists applications_worker_queue_idx
  on public.applications (status, next_attempt_at, applied_at);
create index if not exists application_events_user_idx
  on public.application_events (user_id, created_at desc);

alter table public.application_events enable row level security;
create policy "users read own application events"
  on public.application_events for select
  using (auth.uid() = user_id);

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('application-receipts', 'application-receipts', false, 5242880, array['image/png'])
on conflict (id) do nothing;

create policy "users read own application receipts"
  on storage.objects for select to authenticated
  using (
    bucket_id = 'application-receipts'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

-- Solo service_role puede ejecutarla. SKIP LOCKED evita que dos workers
-- procesen la misma candidatura simultáneamente.
create or replace function public.claim_next_easy_application(claiming_worker text)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  claimed_id uuid;
begin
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
