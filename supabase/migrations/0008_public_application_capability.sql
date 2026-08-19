alter table public.jobs
  add column if not exists application_capability text not null default 'external'
    check (application_capability in ('automatic', 'assisted', 'external')),
  add column if not exists application_provider text;

create or replace function public.sync_job_application_capability()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  target_job_id uuid := coalesce(new.job_id, old.job_id);
begin
  update public.jobs
  set
    application_capability = coalesce((
      select case
        when target.mode = 'infojobs' then 'automatic'
        when target.mode = 'email' and target.email_authorized is true then 'automatic'
        when target.mode = 'browser' and target.provider in ('greenhouse', 'lever') then 'assisted'
        else 'external'
      end
      from public.job_application_targets target
      where target.job_id = target_job_id
    ), 'external'),
    application_provider = (
      select case
        when target.mode = 'email' then 'email'
        when target.mode = 'infojobs' then 'infojobs'
        else target.provider
      end
      from public.job_application_targets target
      where target.job_id = target_job_id
    )
  where id = target_job_id;

  return coalesce(new, old);
end;
$$;

drop trigger if exists sync_job_application_capability on public.job_application_targets;
create trigger sync_job_application_capability
after insert or update or delete on public.job_application_targets
for each row execute function public.sync_job_application_capability();

update public.jobs job
set
  application_capability = case
    when target.mode = 'infojobs' then 'automatic'
    when target.mode = 'email' and target.email_authorized is true then 'automatic'
    when target.mode = 'browser' and target.provider in ('greenhouse', 'lever') then 'assisted'
    else 'external'
  end,
  application_provider = case
    when target.mode = 'email' then 'email'
    when target.mode = 'infojobs' then 'infojobs'
    else target.provider
  end
from public.job_application_targets target
where target.job_id = job.id;

