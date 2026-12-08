-- TripSplit PostgreSQL / Supabase Schema
-- Run this entire script in your Supabase Dashboard -> SQL Editor -> New Query

create extension if not exists pgcrypto;

-- 1. Trips
create table if not exists public.trips (
  id uuid primary key default gen_random_uuid(),
  join_code text not null unique,
  name text not null,
  origin text not null,
  destination text not null,
  start_date date not null,
  end_date date not null,
  base_currency text not null default 'INR',
  status text not null default 'active' check (status in ('active', 'closed')),
  version integer not null default 1,
  created_at timestamptz not null default now()
);

-- 2. Members (supports late joiners, early leavers, and Admin vs Member roles)
create table if not exists public.members (
  id uuid primary key default gen_random_uuid(),
  trip_id uuid not null references public.trips(id) on delete cascade,
  name text not null,
  role text not null default 'member' check (role in ('admin', 'member')),
  status text not null default 'active' check (status in ('active', 'left')),
  joined_at timestamptz not null default now(),
  left_at timestamptz null,
  session_token text not null default encode(gen_random_bytes(16), 'hex'),
  created_at timestamptz not null default now()
);

-- 3. Multi-Stop Route (travel_mode_from_prev models the leg entering each stop)
create table if not exists public.stops (
  id uuid primary key default gen_random_uuid(),
  trip_id uuid not null references public.trips(id) on delete cascade,
  name text not null,
  order_index integer not null,
  arrival_at timestamptz null,
  departure_at timestamptz null,
  duration_minutes integer null check (duration_minutes is null or duration_minutes >= 0),
  notes text null,
  travel_mode_from_prev text null check (
    travel_mode_from_prev is null
    or travel_mode_from_prev in ('car', 'bus', 'train', 'flight', 'bike', 'walking')
  ),
  latitude double precision null,
  longitude double precision null,
  version integer not null default 1,
  created_at timestamptz not null default now()
);

-- 4. Expenses (all monetary values stored in integer minor units, e.g. paise/cents)
create table if not exists public.expenses (
  id uuid primary key default gen_random_uuid(),
  trip_id uuid not null references public.trips(id) on delete cascade,
  title text not null,
  amount_minor bigint not null check (amount_minor > 0),
  category text not null check (
    category in ('stay', 'food', 'transport', 'activities', 'shopping', 'other')
  ),
  expense_date timestamptz not null,
  paid_by_member_id uuid not null references public.members(id),
  split_type text not null check (split_type in ('equal', 'exact')),
  is_fixed_advance boolean not null default false,
  created_by_member_id uuid null references public.members(id),
  version integer not null default 1,
  created_at timestamptz not null default now()
);

-- 5. Expense Splits
create table if not exists public.expense_splits (
  id uuid primary key default gen_random_uuid(),
  expense_id uuid not null references public.expenses(id) on delete cascade,
  member_id uuid not null references public.members(id),
  share_minor bigint not null check (share_minor >= 0),
  is_admin_override boolean not null default false,
  unique (expense_id, member_id)
);

-- Helpful Indexes
create index if not exists idx_trips_join_code on public.trips(join_code);
create index if not exists idx_members_trip_id on public.members(trip_id);
create index if not exists idx_stops_trip_order on public.stops(trip_id, order_index);
create index if not exists idx_expenses_trip_date on public.expenses(trip_id, expense_date);
create index if not exists idx_expense_splits_expense on public.expense_splits(expense_id);
create index if not exists idx_expense_splits_member on public.expense_splits(member_id);

-- Atomic RPC: Insert a stop at any index (including mid-route) safely under concurrency
create or replace function public.insert_stop_at(
  p_trip_id uuid,
  p_name text,
  p_insert_index integer,
  p_travel_mode text default 'car',
  p_arrival_at timestamptz default null,
  p_departure_at timestamptz default null,
  p_duration_minutes integer default null,
  p_notes text default null,
  p_latitude double precision default null,
  p_longitude double precision default null
)
returns public.stops
language plpgsql
security definer
as $$
declare
  v_count integer;
  v_target_idx integer;
  v_mode text;
  v_new_stop public.stops;
begin
  -- Lock parent trip row so simultaneous stop edits serialize cleanly
  perform id from public.trips where id = p_trip_id for update;

  select count(*) into v_count from public.stops where trip_id = p_trip_id;
  v_target_idx := greatest(0, least(coalesce(p_insert_index, v_count), v_count));

  -- Shift existing stops at or after v_target_idx
  update public.stops
  set order_index = order_index + 1,
      version = version + 1
  where trip_id = p_trip_id
    and order_index >= v_target_idx;

  -- Origin (index 0) has no incoming travel mode; subsequent stops default to car if null
  if v_target_idx = 0 then
    v_mode := null;
    -- Ensure the former origin (now index 1) gets a default travel mode if it had none
    update public.stops
    set travel_mode_from_prev = coalesce(travel_mode_from_prev, 'car')
    where trip_id = p_trip_id and order_index = 1;
  else
    v_mode := coalesce(p_travel_mode, 'car');
  end if;

  insert into public.stops (
    trip_id, name, order_index, arrival_at, departure_at,
    duration_minutes, notes, travel_mode_from_prev, latitude, longitude
  )
  values (
    p_trip_id, p_name, v_target_idx, p_arrival_at, p_departure_at,
    p_duration_minutes, p_notes, v_mode, p_latitude, p_longitude
  )
  returning * into v_new_stop;

  update public.trips
  set version = version + 1
  where id = p_trip_id;

  return v_new_stop;
end;
$$;

-- Atomic RPC: Reorder stops with optimistic trip version check
create or replace function public.reorder_stops(
  p_trip_id uuid,
  p_stop_ids uuid[],
  p_expected_trip_version integer
)
returns integer
language plpgsql
security definer
as $$
declare
  v_current_version integer;
  v_stop_count integer;
  v_idx integer;
  v_stop_id uuid;
begin
  select version into v_current_version
  from public.trips
  where id = p_trip_id
  for update;

  if v_current_version is null then
    raise exception 'TRIP_NOT_FOUND';
  end if;

  if v_current_version <> p_expected_trip_version then
    raise exception 'VERSION_CONFLICT';
  end if;

  select count(*) into v_stop_count from public.stops where trip_id = p_trip_id;
  if coalesce(array_length(p_stop_ids, 1), 0) <> v_stop_count then
    raise exception 'STOP_LIST_MISMATCH';
  end if;

  v_idx := 0;
  foreach v_stop_id in array p_stop_ids loop
    update public.stops
    set order_index = v_idx,
        travel_mode_from_prev = case
          when v_idx = 0 then null
          else coalesce(travel_mode_from_prev, 'car')
        end,
        version = version + 1
    where id = v_stop_id and trip_id = p_trip_id;

    v_idx := v_idx + 1;
  end loop;

  update public.trips
  set version = version + 1
  where id = p_trip_id
  returning version into v_current_version;

  return v_current_version;
end;
$$;

-- Atomic RPC: Delete a stop and compact order_index
create or replace function public.delete_stop_and_reindex(
  p_trip_id uuid,
  p_stop_id uuid
)
returns void
language plpgsql
security definer
as $$
begin
  perform id from public.trips where id = p_trip_id for update;

  delete from public.stops where id = p_stop_id and trip_id = p_trip_id;

  with ranked as (
    select id, (row_number() over (order by order_index asc, created_at asc) - 1) as new_idx
    from public.stops
    where trip_id = p_trip_id
  )
  update public.stops s
  set order_index = r.new_idx,
      travel_mode_from_prev = case
        when r.new_idx = 0 then null
        else coalesce(s.travel_mode_from_prev, 'car')
      end,
      version = s.version + 1
  from ranked r
  where s.id = r.id;

  update public.trips
  set version = version + 1
  where id = p_trip_id;
end;
$$;

-- Enable Supabase Realtime on TripSplit tables
do $$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'trips'
  ) then
    alter publication supabase_realtime add table public.trips;
  end if;

  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'members'
  ) then
    alter publication supabase_realtime add table public.members;
  end if;

  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'stops'
  ) then
    alter publication supabase_realtime add table public.stops;
  end if;

  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'expenses'
  ) then
    alter publication supabase_realtime add table public.expenses;
  end if;

  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'expense_splits'
  ) then
    alter publication supabase_realtime add table public.expense_splits;
  end if;
end $$;

-- Grant schema, table, sequence, and RPC execution permissions to Supabase API roles
grant usage on schema public to postgres, anon, authenticated, service_role;
grant all privileges on all tables in schema public to postgres, anon, authenticated, service_role;
grant all privileges on all sequences in schema public to postgres, anon, authenticated, service_role;
grant all privileges on all routines in schema public to postgres, anon, authenticated, service_role;

alter default privileges in schema public
  grant all on tables to postgres, anon, authenticated, service_role;
alter default privileges in schema public
  grant all on sequences to postgres, anon, authenticated, service_role;
alter default privileges in schema public
  grant all on routines to postgres, anon, authenticated, service_role;
