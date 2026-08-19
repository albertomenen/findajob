-- Envíos por email: autorización explícita, límites y trazabilidad de entrega.
alter table public.job_application_targets
  add column if not exists email_authorized boolean not null default false,
  add column if not exists email_authorized_at timestamptz,
  add column if not exists email_source_url text;

alter table public.job_application_targets
  drop constraint if exists job_application_targets_email_requires_address;

alter table public.job_application_targets
  add constraint job_application_targets_email_requires_address
  check (mode <> 'email' or apply_email is not null);

alter table public.applications
  add column if not exists delivery_channel text,
  add column if not exists recipient_domain text,
  add column if not exists delivery_status text,
  add column if not exists delivered_at timestamptz,
  add column if not exists bounced_at timestamptz;

alter table public.applications
  drop constraint if exists applications_delivery_channel_check;

alter table public.applications
  add constraint applications_delivery_channel_check
  check (delivery_channel is null or delivery_channel in ('email', 'browser', 'infojobs', 'external'));

alter table public.applications
  drop constraint if exists applications_delivery_status_check;

alter table public.applications
  add constraint applications_delivery_status_check
  check (
    delivery_status is null
    or delivery_status in ('accepted', 'sent', 'delivered', 'delayed', 'bounced', 'complained', 'failed', 'suppressed')
  );

create index if not exists applications_email_user_rate_idx
  on public.applications (user_id, applied_at desc)
  where delivery_channel = 'email';

create index if not exists applications_email_domain_rate_idx
  on public.applications (recipient_domain, applied_at desc)
  where delivery_channel = 'email';

create unique index if not exists applications_external_reference_unique_idx
  on public.applications (external_reference)
  where external_reference is not null;

alter table public.application_events
  add column if not exists external_event_id text;

create unique index if not exists application_events_external_event_unique_idx
  on public.application_events (external_event_id)
  where external_event_id is not null;

create table if not exists public.email_suppressions (
  recipient_email text primary key,
  reason text not null check (reason in ('bounced', 'complained', 'failed', 'suppressed')),
  external_reference text,
  details text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.resend_webhook_events (
  id text primary key,
  application_id uuid not null references public.applications(id) on delete cascade,
  event_type text not null,
  external_reference text not null,
  occurred_at timestamptz not null,
  processed_at timestamptz,
  processing_error text,
  created_at timestamptz not null default now()
);

create index if not exists resend_webhook_events_application_idx
  on public.resend_webhook_events (application_id, occurred_at desc);

alter table public.email_suppressions enable row level security;
alter table public.resend_webhook_events enable row level security;

-- Sin políticas públicas: solo las funciones con service role pueden acceder.
