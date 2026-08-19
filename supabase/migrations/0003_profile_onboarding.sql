-- Preferencias recogidas durante el assessment inicial de Landeo.
alter table public.profiles
  add column if not exists max_salary integer,
  add column if not exists onboarding_answers jsonb not null default '{}',
  add column if not exists onboarding_completed_at timestamptz;

alter table public.profiles
  drop constraint if exists profiles_salary_range_check;

alter table public.profiles
  add constraint profiles_salary_range_check
  check (
    (min_salary is null or min_salary >= 0)
    and (max_salary is null or max_salary >= 0)
    and (min_salary is null or max_salary is null or max_salary >= min_salary)
  );
