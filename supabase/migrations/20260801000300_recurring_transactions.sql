create table public.recurring_transactions (
  user_id uuid not null references auth.users(id) on delete cascade,
  source_id uuid not null,
  occurrence_date date not null,
  created_at timestamptz not null default now(),
  primary key(user_id,source_id,occurrence_date),
  foreign key(user_id,source_id) references public.transactions(user_id,id) on delete cascade
);
alter table public.recurring_transactions enable row level security;
revoke all on public.recurring_transactions from public, anon, authenticated;
create index recurring_transaction_sources on public.transactions(user_id,entry_date) where recurrence <> 'none';

create function public.record_jarvis_recurrences() returns integer
language plpgsql security definer set search_path = '' as $$
declare
  owner_id uuid := auth.uid();
  user_zone text;
  local_day date;
  generated integer;
begin
  if owner_id is null then raise exception 'Sign in first' using errcode = '42501'; end if;
  perform pg_advisory_xact_lock(hashtextextended(owner_id::text,0));
  select time_zone into user_zone from public.user_preferences where user_id = owner_id;
  local_day := (now() at time zone coalesce(user_zone,'UTC'))::date;
  with due as (
    select t.id, days.day::date as date from public.transactions t
    cross join lateral generate_series(
      greatest(t.entry_date + 1,local_day - 364)::timestamp,local_day::timestamp,interval '1 day'
    ) days(day)
    where t.user_id = owner_id and t.recurrence <> 'none'
      and public.jarvis_occurs(t.entry_date,days.day::date,t.recurrence)
  ), new_occurrences as (
    insert into public.recurring_transactions(user_id,source_id,occurrence_date)
    select owner_id,id,date from due on conflict do nothing returning source_id,occurrence_date
  )
  insert into public.transactions(user_id,amount_minor,currency,type,category_id,description,entry_date,payment_method,recurrence)
  select owner_id,t.amount_minor,t.currency,t.type,t.category_id,t.description,r.occurrence_date,t.payment_method,'none'
  from new_occurrences r join public.transactions t on t.id = r.source_id;
  get diagnostics generated = row_count;
  if generated > 0 then
    insert into public.workspace_versions(user_id) values(owner_id)
      on conflict(user_id) do update set changed_at = now();
  end if;
  return generated;
end $$;
revoke all on function public.record_jarvis_recurrences() from public, anon, authenticated, service_role;
grant execute on function public.record_jarvis_recurrences() to authenticated;
