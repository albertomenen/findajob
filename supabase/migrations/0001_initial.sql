-- SproutES MVP: datos, seguridad por usuario y almacenamiento privado de CV.
create extension if not exists pgcrypto;

create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  full_name text not null default '',
  email text,
  role text not null default '',
  location text not null default 'España',
  phone text,
  skills text[] not null default '{}',
  work_modes text[] not null default '{}',
  min_salary integer,
  cv_path text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.jobs (
  id uuid primary key default gen_random_uuid(),
  source text not null,
  external_id text,
  company text not null,
  title text not null,
  summary text not null default '',
  description text not null default '',
  location text not null default 'España',
  work_mode text,
  salary_min integer,
  salary_max integer,
  contract_type text,
  seniority text,
  industry text,
  apply_mode text not null default 'external' check (apply_mode in ('direct', 'questions', 'external')),
  status text not null default 'active' check (status in ('draft', 'active', 'closed')),
  published_at timestamptz,
  expires_at timestamptz,
  metadata jsonb not null default '{}',
  created_at timestamptz not null default now(),
  unique nulls not distinct (source, external_id)
);

-- El email/endpoint de aplicación no se expone a la app móvil.
create table public.job_application_targets (
  job_id uuid primary key references public.jobs(id) on delete cascade,
  mode text not null check (mode in ('email', 'infojobs', 'external')),
  apply_email text,
  apply_url text,
  metadata jsonb not null default '{}',
  created_at timestamptz not null default now()
);

create table public.swipes (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  job_id uuid not null references public.jobs(id) on delete cascade,
  direction text not null check (direction in ('left', 'right', 'save')),
  created_at timestamptz not null default now(),
  unique (user_id, job_id)
);

create table public.applications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  job_id uuid not null references public.jobs(id) on delete cascade,
  status text not null default 'queued' check (status in ('queued', 'sent', 'action_required', 'viewed', 'interview', 'rejected', 'failed')),
  cv_path text not null,
  answers jsonb not null default '{}',
  external_reference text,
  error_message text,
  applied_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, job_id)
);

create table public.messages (
  id uuid primary key default gen_random_uuid(),
  application_id uuid not null references public.applications(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  direction text not null check (direction in ('inbound', 'outbound')),
  subject text,
  body text not null default '',
  read_at timestamptz,
  created_at timestamptz not null default now()
);

-- Tokens OAuth de proveedores: solo son accesibles desde Edge Functions con service role.
create table public.user_integrations (
  user_id uuid not null references auth.users(id) on delete cascade,
  provider text not null check (provider in ('infojobs')),
  access_token text not null,
  refresh_token text,
  expires_at timestamptz,
  metadata jsonb not null default '{}',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (user_id, provider)
);

create table public.oauth_states (
  state uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  provider text not null check (provider in ('infojobs')),
  expires_at timestamptz not null default (now() + interval '10 minutes'),
  created_at timestamptz not null default now()
);

create index jobs_feed_idx on public.jobs (status, published_at desc);
create index swipes_user_idx on public.swipes (user_id, created_at desc);
create index applications_user_idx on public.applications (user_id, applied_at desc);
create index messages_user_idx on public.messages (user_id, created_at desc);

alter table public.profiles enable row level security;
alter table public.jobs enable row level security;
alter table public.job_application_targets enable row level security;
alter table public.swipes enable row level security;
alter table public.applications enable row level security;
alter table public.messages enable row level security;
alter table public.user_integrations enable row level security;
alter table public.oauth_states enable row level security;

create policy "active jobs are readable" on public.jobs for select using (status = 'active');
create policy "users read own profile" on public.profiles for select using (auth.uid() = id);
create policy "users create own profile" on public.profiles for insert with check (auth.uid() = id);
create policy "users update own profile" on public.profiles for update using (auth.uid() = id) with check (auth.uid() = id);
create policy "users read own swipes" on public.swipes for select using (auth.uid() = user_id);
create policy "users create own swipes" on public.swipes for insert with check (auth.uid() = user_id);
create policy "users update own swipes" on public.swipes for update using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "users read own applications" on public.applications for select using (auth.uid() = user_id);
create policy "users create own applications" on public.applications for insert with check (auth.uid() = user_id);
create policy "users read own messages" on public.messages for select using (auth.uid() = user_id);

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('cvs', 'cvs', false, 10485760, array['application/pdf', 'application/msword', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'])
on conflict (id) do nothing;

create policy "users upload own cv" on storage.objects for insert to authenticated
with check (bucket_id = 'cvs' and (storage.foldername(name))[1] = auth.uid()::text);
create policy "users read own cv" on storage.objects for select to authenticated
using (bucket_id = 'cvs' and (storage.foldername(name))[1] = auth.uid()::text);
create policy "users replace own cv" on storage.objects for update to authenticated
using (bucket_id = 'cvs' and (storage.foldername(name))[1] = auth.uid()::text)
with check (bucket_id = 'cvs' and (storage.foldername(name))[1] = auth.uid()::text);
create policy "users delete own cv" on storage.objects for delete to authenticated
using (bucket_id = 'cvs' and (storage.foldername(name))[1] = auth.uid()::text);
