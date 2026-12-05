create domain public.jarvis_currency as text check (value in ('USD','BRL','EUR','GBP'));
create domain public.jarvis_label as text check (length(trim(value)) between 1 and 100);
create domain public.jarvis_notes as text check (length(value) <= 1000);
create domain public.jarvis_minor as bigint check (value between 0 and 100000000000);
create domain public.jarvis_quantity as numeric(10,2) check (value between 0 and 1000000);
create domain public.jarvis_color as text check (value ~ '^#[0-9a-fA-F]{6}$');
create domain public.jarvis_clock as text check (value ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$');
create type public.jarvis_transaction_type as enum ('expense','income','transfer','savings');
create type public.jarvis_recurrence as enum ('none','weekly','monthly','yearly');
create type public.jarvis_reminder_kind as enum ('Routine','Workout','Meal','Financial limit','Financial goal','Recurring bill','Personal');
create type public.jarvis_metric as enum ('Body weight','Muscle mass','Body fat','Running distance','Workout frequency');
create type public.jarvis_icon as enum ('wallet','food','car','home','heart','book','coffee','briefcase','dumbbell','moon','target','plane','shopping','clock');

create table public.profiles (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  revision integer not null default 0 check (revision >= 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  display_name text not null check (length(trim(display_name)) between 1 and 100),
  onboarded boolean not null default false, unique (user_id),
  unique(user_id,id)
);

create table public.user_preferences (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  revision integer not null default 0 check (revision >= 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  currency public.jarvis_currency not null default 'USD',
  time_zone text not null default 'UTC',
  units text not null check (units in ('imperial','metric')),
  time_format text not null check (time_format in ('12','24')),
  first_day smallint not null check (first_day between 0 and 6),
  workout_days smallint[] not null check (workout_days <@ array[0,1,2,3,4,5,6]::smallint[]),
  metrics text[] not null check (metrics <@ array['Body weight','Muscle mass','Body fat','Running distance','Workout frequency']), unique (user_id),
  unique(user_id,id)
);

create table public.dashboard_preferences (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  revision integer not null default 0 check (revision >= 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  hidden text[] not null check (hidden <@ array['finances','routine','workouts','nutrition','goals','reminders']), unique (user_id),
  unique(user_id,id)
);

create table public.financial_categories (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  revision integer not null default 0 check (revision >= 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  name public.jarvis_label not null,
  color public.jarvis_color not null,
  icon public.jarvis_icon not null,
  type public.jarvis_transaction_type not null,
  budget_minor public.jarvis_minor,
  budget_currency public.jarvis_currency,
  archived boolean not null,
  check ((budget_minor is null) = (budget_currency is null)),
  unique(user_id,id)
);

create table public.transactions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  revision integer not null default 0 check (revision >= 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  amount_minor public.jarvis_minor not null check (amount_minor > 0),
  currency public.jarvis_currency not null,
  type public.jarvis_transaction_type not null,
  category_id uuid,
  description public.jarvis_label not null,
  entry_date date not null,
  payment_method public.jarvis_notes,
  recurrence public.jarvis_recurrence not null, foreign key (user_id, category_id) references public.financial_categories(user_id,id) on delete set null (category_id),
  unique(user_id,id)
);

create table public.monthly_budgets (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  revision integer not null default 0 check (revision >= 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  month date not null check (extract(day from month) = 1),
  currency public.jarvis_currency not null,
  income_minor public.jarvis_minor,
  budget_minor public.jarvis_minor,
  savings_minor public.jarvis_minor, unique(user_id,month,currency),
  unique(user_id,id)
);

create table public.category_budgets (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  revision integer not null default 0 check (revision >= 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  month date not null check (extract(day from month) = 1),
  currency public.jarvis_currency not null,
  category_id uuid not null,
  amount_minor public.jarvis_minor not null, foreign key (user_id,category_id) references public.financial_categories(user_id,id) on delete cascade, unique(user_id,month,currency,category_id),
  unique(user_id,id)
);

create table public.daily_spending_limits (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  revision integer not null default 0 check (revision >= 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  weekday smallint not null check (weekday between 0 and 6),
  category_id uuid,
  currency public.jarvis_currency not null,
  amount_minor public.jarvis_minor not null, foreign key (user_id,category_id) references public.financial_categories(user_id,id) on delete cascade, unique nulls not distinct(user_id,weekday,currency,category_id),
  unique(user_id,id)
);

create table public.financial_goals (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  revision integer not null default 0 check (revision >= 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  name public.jarvis_label not null,
  currency public.jarvis_currency not null,
  target_minor public.jarvis_minor not null check (target_minor > 0),
  initial_minor public.jarvis_minor not null,
  target_date date,
  icon public.jarvis_icon not null,
  color public.jarvis_color not null,
  unique(user_id,id)
);

create table public.financial_contributions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  revision integer not null default 0 check (revision >= 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  goal_id uuid not null,
  amount_minor public.jarvis_minor not null check (amount_minor > 0),
  entry_date date not null,
  note public.jarvis_notes, foreign key (user_id,goal_id) references public.financial_goals(user_id,id) on delete cascade,
  unique(user_id,id)
);

create table public.workout_checkins (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  revision integer not null default 0 check (revision >= 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  entry_date date not null, unique(user_id,entry_date),
  unique(user_id,id)
);

create table public.nutrition_goals (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  revision integer not null default 0 check (revision >= 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  calories public.jarvis_quantity check (calories > 0),
  protein public.jarvis_quantity check (protein > 0),
  carbohydrates public.jarvis_quantity check (carbohydrates > 0),
  fat public.jarvis_quantity check (fat > 0),
  fiber public.jarvis_quantity check (fiber > 0),
  track_carbohydrates boolean not null,
  track_fat boolean not null,
  track_fiber boolean not null, unique(user_id),
  unique(user_id,id)
);

create table public.meals (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  revision integer not null default 0 check (revision >= 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  name public.jarvis_label not null,
  entry_date date not null,
  entry_time public.jarvis_clock,
  calories public.jarvis_quantity not null,
  protein public.jarvis_quantity not null,
  carbohydrates public.jarvis_quantity,
  fat public.jarvis_quantity,
  fiber public.jarvis_quantity,
  unique(user_id,id)
);

create table public.health_metrics (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  revision integer not null default 0 check (revision >= 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  metric public.jarvis_metric not null,
  value public.jarvis_quantity not null,
  entry_date date not null, unique(user_id,metric,entry_date),
  unique(user_id,id)
);

create table public.health_goals (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  revision integer not null default 0 check (revision >= 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  metric public.jarvis_metric not null,
  target public.jarvis_quantity not null check (target > 0), unique(user_id,metric),
  unique(user_id,id)
);

create table public.routine_templates (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  revision integer not null default 0 check (revision >= 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  name public.jarvis_label not null,
  unique(user_id,id)
);

create table public.routine_activities (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  revision integer not null default 0 check (revision >= 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  title public.jarvis_label not null,
  description public.jarvis_notes,
  start_time public.jarvis_clock not null,
  end_time public.jarvis_clock not null check (end_time <> start_time),
  weekdays smallint[] not null check (weekdays <@ array[0,1,2,3,4,5,6]::smallint[]),
  category public.jarvis_label not null,
  color public.jarvis_color not null,
  icon public.jarvis_icon not null,
  recurrence text not null check (recurrence in ('weekly','once')),
  entry_date date,
  template_id uuid,
  reminder_minutes smallint check (reminder_minutes between 0 and 120),
  alternatives text[] not null check (cardinality(alternatives) <= 12),
  position smallint not null check (position between 0 and 10000), check ((recurrence = 'weekly' and cardinality(weekdays) > 0) or (recurrence = 'once' and entry_date is not null)), foreign key(user_id,template_id) references public.routine_templates(user_id,id) on delete set null (template_id),
  unique(user_id,id)
);

create table public.routine_assignments (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  revision integer not null default 0 check (revision >= 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  template_id uuid not null,
  entry_date date not null, unique(user_id,entry_date), foreign key(user_id,template_id) references public.routine_templates(user_id,id) on delete cascade,
  unique(user_id,id)
);

create table public.routine_completions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  revision integer not null default 0 check (revision >= 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  activity_id uuid not null,
  entry_date date not null,
  alternative text check(length(alternative) <= 100), unique(user_id,activity_id,entry_date), foreign key(user_id,activity_id) references public.routine_activities(user_id,id) on delete cascade,
  unique(user_id,id)
);

create table public.reminders (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  revision integer not null default 0 check (revision >= 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  title public.jarvis_label not null,
  kind public.jarvis_reminder_kind not null,
  entry_date date not null,
  entry_time public.jarvis_clock not null,
  recurrence public.jarvis_recurrence not null,
  enabled boolean not null,
  unique(user_id,id)
);

create table public.notification_preferences (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  revision integer not null default 0 check (revision >= 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  enabled boolean not null,
  quiet_start public.jarvis_clock,
  quiet_end public.jarvis_clock,
  kinds public.jarvis_reminder_kind[] not null, check ((quiet_start is null) = (quiet_end is null)), unique(user_id),
  unique(user_id,id)
);

create table public.workspace_versions (
  user_id uuid primary key references auth.users(id) on delete cascade,
  changed_at timestamptz not null default now()
);
create table public.operation_receipts (
  user_id uuid not null references auth.users(id) on delete cascade,
  id uuid not null,
  created_at timestamptz not null default now(),
  primary key (user_id,id)
);
alter table public.operation_receipts enable row level security;
revoke all on public.operation_receipts from public, anon, authenticated;
alter table public.workspace_versions enable row level security;
revoke all on public.workspace_versions from public, anon, authenticated;
grant select on public.workspace_versions to authenticated;
create policy own_workspace_version on public.workspace_versions for select to authenticated
  using (user_id = (select auth.uid()));
do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    alter publication supabase_realtime add table public.workspace_versions;
  end if;
end $$;

do $$
declare current_table text;
begin
  foreach current_table in array array['profiles', 'user_preferences', 'dashboard_preferences', 'financial_categories', 'transactions', 'monthly_budgets', 'category_budgets', 'daily_spending_limits', 'financial_goals', 'financial_contributions', 'workout_checkins', 'nutrition_goals', 'meals', 'health_metrics', 'health_goals', 'routine_templates', 'routine_activities', 'routine_assignments', 'routine_completions', 'reminders', 'notification_preferences']
  loop
    execute format('alter table public.%I enable row level security', current_table);
    execute format('revoke all on public.%I from public, anon, authenticated', current_table);
    execute format('grant select on public.%I to authenticated', current_table);
    execute format('create policy own_records on public.%I for select to authenticated using (user_id = (select auth.uid()))', current_table);
  end loop;
end $$;

create index transactions_by_date on public.transactions(user_id,entry_date desc);
create index transactions_by_category on public.transactions(user_id,category_id);
create index contributions_by_goal on public.financial_contributions(user_id,goal_id,entry_date);
create index meals_by_date on public.meals(user_id,entry_date desc);
create index reminders_by_date on public.reminders(user_id,entry_date);

create function public.jarvis_validate_workspace() returns trigger language plpgsql set search_path = ''
as $$
declare user_zone text;
begin
  if tg_table_name = 'user_preferences' then
    if not exists (select 1 from pg_catalog.pg_timezone_names where name = new.time_zone) then
      raise exception 'Invalid time zone' using errcode = '23514';
    end if;
  elsif tg_table_name = 'workout_checkins' then
    select time_zone into user_zone from public.user_preferences where user_id = new.user_id;
    if new.entry_date > (now() at time zone coalesce(user_zone, 'UTC'))::date then
      raise exception 'Workout check-ins cannot be in the future' using errcode = '23514';
    end if;
  end if;
  return new;
end $$;
create trigger verify_time_zone before insert or update on public.user_preferences
  for each row execute function public.jarvis_validate_workspace();
create trigger verify_workout_date before insert or update on public.workout_checkins
  for each row execute function public.jarvis_validate_workspace();
revoke all on function public.jarvis_validate_workspace() from public, anon, authenticated, service_role;

create function public.apply_jarvis_operation(operation_key uuid, entity_name text, record_id uuid, expected_revision integer, payload jsonb)
returns text language plpgsql security definer set search_path = ''
as $$
declare
  owner_id uuid := auth.uid();
  column_list text;
  select_list text;
  set_list text;
  affected integer;
begin
  if owner_id is null then raise exception 'Sign in first' using errcode = '42501'; end if;
  if entity_name not in ('profiles', 'user_preferences', 'dashboard_preferences', 'financial_categories', 'transactions', 'monthly_budgets', 'category_budgets', 'daily_spending_limits', 'financial_goals', 'financial_contributions', 'workout_checkins', 'nutrition_goals', 'meals', 'health_metrics', 'health_goals', 'routine_templates', 'routine_activities', 'routine_assignments', 'routine_completions', 'reminders', 'notification_preferences') or entity_name is null or record_id is null or operation_key is null then
    raise exception 'Invalid operation' using errcode = '22023';
  end if;
  perform pg_advisory_xact_lock(hashtextextended(owner_id::text, 0));
  if exists (select 1 from public.operation_receipts where user_id = owner_id and id = operation_key) then
    return 'applied';
  end if;
  if payload is null or payload = 'null'::jsonb then
    execute format('delete from public.%I where user_id = $1 and id = $2 and revision = $3', entity_name)
      using owner_id, record_id, expected_revision;
    get diagnostics affected = row_count;
  else
    if jsonb_typeof(payload) <> 'object' then raise exception 'Invalid record' using errcode = '22023'; end if;
    select string_agg(format('%I', column_name), ', '),
      string_agg(format('incoming.%I', column_name), ', '),
      string_agg(format('%I = incoming.%I', column_name, column_name), ', ')
      into column_list, select_list, set_list
      from information_schema.columns
      where table_schema = 'public' and table_name = entity_name
        and column_name not in ('id','user_id','revision','created_at','updated_at');
    if expected_revision is null then
      execute format('insert into public.%I (id,user_id,%s) select $1,$2,%s from jsonb_populate_record(null::public.%I,$3) as incoming on conflict do nothing', entity_name, column_list, select_list, entity_name)
        using record_id, owner_id, payload;
    else
      execute format('update public.%I as target set %s, revision = target.revision + 1, updated_at = now() from jsonb_populate_record(null::public.%I,$1) as incoming where target.user_id = $2 and target.id = $3 and target.revision = $4', entity_name, set_list, entity_name)
        using payload, owner_id, record_id, expected_revision;
    end if;
    get diagnostics affected = row_count;
  end if;
  if affected = 0 then return 'conflict'; end if;
  insert into public.operation_receipts (user_id,id) values (owner_id,operation_key);
  insert into public.workspace_versions(user_id) values(owner_id)
    on conflict(user_id) do update set changed_at = now();
  return 'applied';
end $$;
revoke all on function public.apply_jarvis_operation(uuid,text,uuid,integer,jsonb) from public, anon, authenticated, service_role;
grant execute on function public.apply_jarvis_operation(uuid,text,uuid,integer,jsonb) to authenticated;

create function public.delete_jarvis_account() returns void language plpgsql
security definer set search_path = ''
as $$
declare owner_id uuid := auth.uid();
begin
  if owner_id is null then raise exception 'Sign in first' using errcode = '42501'; end if;
  delete from auth.users where id = owner_id;
end $$;
revoke all on function public.delete_jarvis_account() from public, anon, authenticated, service_role;
grant execute on function public.delete_jarvis_account() to authenticated;

