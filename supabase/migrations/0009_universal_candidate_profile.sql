-- Perfil universal reutilizable para completar formularios ATS y auditar el consentimiento.
alter table public.profiles
  add column if not exists universal_profile jsonb not null default '{}'::jsonb,
  add column if not exists cover_letter_path text,
  add column if not exists universal_profile_completed_at timestamptz,
  add column if not exists privacy_consent_at timestamptz,
  add column if not exists automatic_application_consent_at timestamptz;

alter table public.profiles
  drop constraint if exists profiles_universal_profile_object_check;

alter table public.profiles
  add constraint profiles_universal_profile_object_check
  check (jsonb_typeof(universal_profile) = 'object');

comment on column public.profiles.universal_profile is
  'Campos reutilizables de candidatura. La versión del objeto permite evolucionar el formato.';
comment on column public.profiles.automatic_application_consent_at is
  'Consentimiento revocable para que Landeo complete y envíe candidaturas tras un swipe a la derecha.';
