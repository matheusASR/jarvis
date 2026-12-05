create table public.push_subscriptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  endpoint text not null unique,
  p256dh text not null,
  auth_secret text not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index push_subscriptions_by_owner on public.push_subscriptions(user_id);
create table public.push_deliveries (
  id uuid primary key default gen_random_uuid(),
  device_id uuid not null references public.push_subscriptions(id) on delete cascade,
  event_key text not null,
  due_at timestamptz not null,
  leased_until timestamptz not null default now(),
  attempts smallint not null default 0,
  done boolean not null default false,
  unique(device_id,event_key)
);
create index push_due_deliveries on public.push_deliveries(due_at,leased_until) where not done;
alter table public.push_subscriptions enable row level security;
alter table public.push_deliveries enable row level security;
revoke all on public.push_subscriptions, public.push_deliveries from public, anon, authenticated;

create function public.register_jarvis_push(target_endpoint text,p256dh_key text,auth_key text)
returns void language plpgsql security definer set search_path = '' as $$
declare owner_id uuid := auth.uid();
begin
  if owner_id is null then raise exception 'Sign in first' using errcode = '42501'; end if;
  if target_endpoint is null or length(target_endpoint) > 2000 or target_endpoint !~ '^https://(fcm\.googleapis\.com|updates\.push\.services\.mozilla\.com|push\.services\.mozilla\.com|web\.push\.apple\.com|[a-z0-9-]+\.push\.apple\.com|[a-z0-9-]+\.notify\.windows\.com)/[^[:space:]]+$'
    or p256dh_key is null or p256dh_key !~ '^[A-Za-z0-9_-]{87}$'
    or auth_key is null or auth_key !~ '^[A-Za-z0-9_-]{22}$' then
      raise exception 'Unsupported subscription' using errcode = '22023';
  end if;
  perform pg_advisory_xact_lock(hashtextextended(owner_id::text,0));
  if exists(select 1 from public.push_subscriptions where endpoint = target_endpoint and user_id <> owner_id) then
    raise exception 'Register a new device subscription' using errcode = '42501';
  end if;
  if not exists(select 1 from public.push_subscriptions where endpoint = target_endpoint)
    and (select count(*) from public.push_subscriptions where user_id = owner_id) >= 20 then
    raise exception 'Subscription limit reached' using errcode = '22023';
  end if;
  insert into public.push_subscriptions(user_id,endpoint,p256dh,auth_secret) values(owner_id,target_endpoint,p256dh_key,auth_key)
  on conflict(endpoint) do update set p256dh = excluded.p256dh,auth_secret = excluded.auth_secret,updated_at = now()
  where public.push_subscriptions.user_id = owner_id;
end $$;

create function public.remove_jarvis_push(target_endpoint text)
returns void language sql security definer set search_path = '' as $$
  delete from public.push_subscriptions where user_id = auth.uid() and endpoint = target_endpoint;
$$;
revoke all on function public.register_jarvis_push(text,text,text), public.remove_jarvis_push(text) from public, anon, authenticated, service_role;
grant execute on function public.register_jarvis_push(text,text,text), public.remove_jarvis_push(text) to authenticated;

create function public.jarvis_occurs(anchor date, target date, frequency public.jarvis_recurrence)
returns boolean language sql immutable set search_path = '' as $$
  select target >= anchor and case frequency
    when 'none' then anchor = target
    when 'weekly' then (target - anchor) % 7 = 0
    when 'monthly' then extract(day from target) = least(extract(day from anchor), extract(day from (date_trunc('month', target::timestamp) + interval '1 month -1 day')))
    when 'yearly' then extract(month from target) = extract(month from anchor)
      and extract(day from target) = least(extract(day from anchor), extract(day from (date_trunc('month', target::timestamp) + interval '1 month -1 day')))
  end;
$$;
revoke all on function public.jarvis_occurs(date,date,public.jarvis_recurrence) from public, anon, authenticated, service_role;

create function public.claim_jarvis_push(batch_size integer default 50)
returns table(delivery_id uuid, endpoint text, p256dh text, auth_secret text)
language plpgsql security definer set search_path = '' as $$
begin
  with owner_minutes as (
    select s.id as device_id,s.user_id,n.kinds,n.quiet_start,n.quiet_end, dates.due,
      dates.due at time zone coalesce(p.time_zone,'UTC') as local_due
    from public.push_subscriptions s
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
    join public.notification_preferences n on n.user_id = s.user_id and n.enabled
    where not d.done and d.attempts < 4 and d.leased_until <= now() and d.due_at >= now() - interval '5 minutes'
    order by d.due_at limit greatest(1,least(batch_size,100)) for update of d skip locked
  ), leased as (
    update public.push_deliveries d set leased_until = now() + interval '1 minute', attempts = attempts + 1
    from candidates c where d.id = c.id returning d.id,d.device_id
  )
  select l.id,s.endpoint,s.p256dh,s.auth_secret from leased l join public.push_subscriptions s on s.id = l.device_id;
end $$;

create function public.finish_jarvis_push(delivery_id uuid,result text)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if result = 'expired' then
    delete from public.push_subscriptions s using public.push_deliveries d where d.id = delivery_id and d.device_id = s.id;
  elsif result in ('sent','failed') then
    update public.push_deliveries set done = true where id = delivery_id;
  end if;
end $$;
revoke all on function public.claim_jarvis_push(integer), public.finish_jarvis_push(uuid,text) from public, anon, authenticated, service_role;
grant execute on function public.claim_jarvis_push(integer), public.finish_jarvis_push(uuid,text) to service_role;
