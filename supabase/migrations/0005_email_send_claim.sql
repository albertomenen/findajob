-- Un token persistente evita dobles envíos si dos peticiones compiten.
alter table public.applications
  add column if not exists email_send_token uuid;

create unique index if not exists applications_email_send_token_unique_idx
  on public.applications (email_send_token)
  where email_send_token is not null;

