-- An empty owner table denies workspace access until the project operator appoints the owner.
create schema jarvis_private;
revoke all on schema jarvis_private from public, anon, authenticated, service_role;

create table jarvis_private.workspace_owner (
  singleton boolean primary key default true check (singleton),
  user_id uuid not null unique references auth.users(id) on delete cascade
);
alter table jarvis_private.workspace_owner enable row level security;
revoke all on jarvis_private.workspace_owner from public, anon, authenticated, service_role;

create function public.is_jarvis_owner() returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from jarvis_private.workspace_owner where user_id = (select auth.uid())
  );
$$;
revoke execute on function public.is_jarvis_owner() from public, anon, authenticated, service_role;
grant execute on function public.is_jarvis_owner() to authenticated;

create function jarvis_private.require_workspace_owner() returns void
language plpgsql stable set search_path = ''
as $$
begin
  if not public.is_jarvis_owner() then
    raise exception 'This workspace is reserved for its configured owner account.' using errcode = '42501';
  end if;
end $$;
revoke execute on function jarvis_private.require_workspace_owner() from public, anon, authenticated, service_role;

do $$
declare table_name text;
begin
  foreach table_name in array array[
    'profiles', 'user_preferences', 'dashboard_preferences', 'financial_categories', 'transactions', 'monthly_budgets', 'category_budgets', 'daily_spending_limits', 'financial_goals', 'financial_contributions', 'workout_checkins', 'nutrition_goals', 'meals', 'health_metrics', 'health_goals', 'routine_templates', 'routine_activities', 'routine_assignments', 'routine_completions', 'reminders', 'notification_preferences', 'workspace_versions'
  ] loop
    execute format(
      'create policy workspace_owner_only on public.%I as restrictive for select to authenticated using ((select public.is_jarvis_owner()))',
      table_name
    );
  end loop;
end $$;

alter function public.apply_jarvis_operation(uuid, text, uuid, integer, jsonb) set schema jarvis_private;
revoke execute on function jarvis_private.apply_jarvis_operation(uuid, text, uuid, integer, jsonb) from public, anon, authenticated, service_role;

create function public.apply_jarvis_operation(operation_key uuid, entity_name text, record_id uuid, expected_revision integer, payload jsonb)
returns text language plpgsql security definer set search_path = ''
as $$
begin
  perform jarvis_private.require_workspace_owner();
  return jarvis_private.apply_jarvis_operation(operation_key, entity_name, record_id, expected_revision, payload);
end $$;
revoke execute on function public.apply_jarvis_operation(uuid, text, uuid, integer, jsonb) from public, anon, authenticated, service_role;
grant execute on function public.apply_jarvis_operation(uuid, text, uuid, integer, jsonb) to authenticated;

alter function public.delete_jarvis_account() set schema jarvis_private;
revoke execute on function jarvis_private.delete_jarvis_account() from public, anon, authenticated, service_role;

create function public.delete_jarvis_account()
returns void language plpgsql security definer set search_path = ''
as $$
begin
  perform jarvis_private.require_workspace_owner();
  perform jarvis_private.delete_jarvis_account();
end $$;
revoke execute on function public.delete_jarvis_account() from public, anon, authenticated, service_role;
grant execute on function public.delete_jarvis_account() to authenticated;

alter function public.record_jarvis_recurrences() set schema jarvis_private;
revoke execute on function jarvis_private.record_jarvis_recurrences() from public, anon, authenticated, service_role;

create function public.record_jarvis_recurrences()
returns integer language plpgsql security definer set search_path = ''
as $$
begin
  perform jarvis_private.require_workspace_owner();
  return jarvis_private.record_jarvis_recurrences();
end $$;
revoke execute on function public.record_jarvis_recurrences() from public, anon, authenticated, service_role;
grant execute on function public.record_jarvis_recurrences() to authenticated;

alter function public.register_jarvis_push(text, text, text) set schema jarvis_private;
revoke execute on function jarvis_private.register_jarvis_push(text, text, text) from public, anon, authenticated, service_role;

create function public.register_jarvis_push(target_endpoint text, p256dh_key text, auth_key text)
returns void language plpgsql security definer set search_path = ''
as $$
begin
  perform jarvis_private.require_workspace_owner();
  perform jarvis_private.register_jarvis_push(target_endpoint, p256dh_key, auth_key);
end $$;
revoke execute on function public.register_jarvis_push(text, text, text) from public, anon, authenticated, service_role;
grant execute on function public.register_jarvis_push(text, text, text) to authenticated;

alter function public.remove_jarvis_push(text) set schema jarvis_private;
revoke execute on function jarvis_private.remove_jarvis_push(text) from public, anon, authenticated, service_role;

create function public.remove_jarvis_push(target_endpoint text)
returns void language plpgsql security definer set search_path = ''
as $$
begin
  perform jarvis_private.require_workspace_owner();
  perform jarvis_private.remove_jarvis_push(target_endpoint);
end $$;
revoke execute on function public.remove_jarvis_push(text) from public, anon, authenticated, service_role;
grant execute on function public.remove_jarvis_push(text) to authenticated;

create or replace function public.claim_jarvis_push(batch_size integer default 50)
returns table(delivery_id uuid, endpoint text, p256dh text, auth_secret text)
language plpgsql security definer set search_path = '' as $$
begin
  with owner_minutes as (
    select s.id as device_id,s.user_id,n.kinds,n.quiet_start,n.quiet_end, dates.due,
      dates.due at time zone coalesce(p.time_zone,'UTC') as local_due
    from public.push_subscriptions s
    join jarvis_private.workspace_owner owner on owner.user_id = s.user_id
    join public.notification_preferences n on n.user_id = s.user_id and n.enabled
    left join public.user_preferences p on p.user_id = s.user_id
    cross join generate_series(date_trunc('minute',now()) - interval '4 minutes',date_trunc('minute',now()),interval '1 minute') dates(due)
  ), available as (
    select m.* from owner_minutes m where m.quiet_start is null or not case
      when m.quiet_start < m.quiet_end then to_char(m.local_due,'HH24:MI') >= m.quiet_start and to_char(m.local_due,'HH24:MI') < m.quiet_end
      when m.quiet_start > m.quiet_end then to_char(m.local_due,'HH24:MI') >= m.quiet_start or to_char(m.local_due,'HH24:MI') < m.quiet_end
      else false end
  ), routine_times as (
    select m.*,a.id as activity_id,a.template_id,a.recurrence,a.entry_date,a.weekdays,
      m.local_due + make_interval(mins => a.reminder_minutes) as activity_start
    from available m join public.routine_activities a on a.user_id = m.user_id and a.reminder_minutes is not null
      and 'Routine' = any(m.kinds)
      and to_char(m.local_due + make_interval(mins => a.reminder_minutes),'HH24:MI') = a.start_time
  ), due_events as (
    select m.device_id,'reminder:'||r.id::text||':'||m.local_due::date::text as event_key,m.due
    from available m join public.reminders r on m.user_id = r.user_id and r.enabled and r.kind = any(m.kinds)
      and r.entry_time = to_char(m.local_due,'HH24:MI') and public.jarvis_occurs(r.entry_date,m.local_due::date,r.recurrence)
    union all
    select a.device_id,'routine:'||a.activity_id::text||':'||a.activity_start::date::text,a.due
    from routine_times a
    where (a.recurrence = 'once' and a.entry_date = a.activity_start::date
      or a.recurrence = 'weekly' and extract(dow from a.activity_start)::smallint = any(a.weekdays))
      and (a.template_id is null or exists(select 1 from public.routine_assignments r
        where r.user_id = a.user_id and r.template_id = a.template_id and r.entry_date = a.activity_start::date))
  )
  insert into public.push_deliveries(device_id,event_key,due_at)
  select device_id,event_key,min(due) from due_events group by device_id,event_key on conflict do nothing;

  return query with candidates as (
    select d.id from public.push_deliveries d join public.push_subscriptions s on s.id = d.device_id
    join jarvis_private.workspace_owner owner on owner.user_id = s.user_id
    join public.notification_preferences n on n.user_id = s.user_id and n.enabled
    where not d.done and d.attempts < 4 and d.leased_until <= now() and d.due_at >= now() - interval '5 minutes'
    order by d.due_at limit greatest(1,least(batch_size,100)) for update of d skip locked
  ), leased as (
    update public.push_deliveries d set leased_until = now() + interval '1 minute', attempts = attempts + 1
    from candidates c where d.id = c.id returning d.id,d.device_id
  )
  select l.id,s.endpoint,s.p256dh,s.auth_secret from leased l join public.push_subscriptions s on s.id = l.device_id;
end $$;

notify pgrst, 'reload schema';
