-- El candidato puede confirmar una candidatura que tuvo que terminar en la
-- web oficial por CAPTCHA o por campos no automatizables.
create or replace function public.confirm_manual_application(target_job_id uuid)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  confirmed_application_id uuid;
begin
  if auth.uid() is null then
    raise exception 'Authentication required';
  end if;

  update public.applications
  set status = 'sent',
      confirmation_url = coalesce(action_url, confirmation_url),
      action_url = null,
      required_fields = '[]'::jsonb,
      error_message = null,
      updated_at = now()
  where user_id = auth.uid()
    and job_id = target_job_id
    and status = 'action_required'
  returning id into confirmed_application_id;

  if confirmed_application_id is null then
    return false;
  end if;

  insert into public.application_events (
    application_id,
    user_id,
    event_type,
    message,
    metadata
  ) values (
    confirmed_application_id,
    auth.uid(),
    'manual_sent',
    'Has confirmado que completaste la candidatura en la web oficial.',
    jsonb_build_object('confirmedByUser', true)
  );

  return true;
end;
$$;

revoke all on function public.confirm_manual_application(uuid) from public, anon;
grant execute on function public.confirm_manual_application(uuid) to authenticated;
